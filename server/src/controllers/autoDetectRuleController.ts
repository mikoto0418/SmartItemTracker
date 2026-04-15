import { Response } from "express";
import { query } from "../config/database";
import { AuthRequest } from "../middleware/auth";

const parseThreshold = (value: unknown) => {
  const numericValue = Number(value);

  if (Number.isNaN(numericValue) || numericValue < 0 || numericValue > 1) {
    return null;
  }

  return Number(numericValue.toFixed(2));
};

const parseSortOrder = (value: unknown) => {
  const numericValue = Number(value);

  if (Number.isNaN(numericValue)) {
    return 0;
  }

  return Math.trunc(numericValue);
};

const getActiveItemType = async (itemTypeId: number) => {
  const result = await query(
    `SELECT id, name, icon, color
       FROM item_types
      WHERE id = $1 AND is_active = true
      LIMIT 1`,
    [itemTypeId],
  );

  return result.rows[0] || null;
};

const getActiveItemTypeByName = async (displayName: string) => {
  const result = await query(
    `SELECT id, name, icon, color
       FROM item_types
      WHERE name = $1 AND is_active = true
      LIMIT 1`,
    [displayName],
  );

  return result.rows[0] || null;
};

const createItemTypeByRuleName = async (displayName: string) => {
  const result = await query(
    `INSERT INTO item_types (name, icon, color, description, is_active)
     VALUES ($1, $2, $3, $4, true)
     RETURNING id, name, icon, color`,
    [displayName, "box", "#6b7280", `${displayName}类物品`],
  );

  return result.rows[0];
};

const resolveRuleItemType = async ({
  itemTypeId,
  displayName,
}: {
  itemTypeId?: number | null;
  displayName: string;
}) => {
  if (itemTypeId) {
    const itemType = await getActiveItemType(itemTypeId);
    if (!itemType) {
      return null;
    }

    return itemType;
  }

  const existingItemType = await getActiveItemTypeByName(displayName);
  if (existingItemType) {
    return existingItemType;
  }

  return createItemTypeByRuleName(displayName);
};

const getRuleDetailById = async (ruleId: number) => {
  const result = await query(
    `SELECT adr.*, it.name AS item_type_name, it.color AS item_type_color, it.icon AS item_type_icon
       FROM auto_detect_rules adr
       JOIN item_types it ON adr.item_type_id = it.id
      WHERE adr.id = $1
      LIMIT 1`,
    [ruleId],
  );

  return result.rows[0] || null;
};

export const getAutoDetectRules = async (req: AuthRequest, res: Response) => {
  try {
    const result = await query(
      `SELECT adr.*, it.name AS item_type_name, it.color AS item_type_color, it.icon AS item_type_icon
         FROM auto_detect_rules adr
         JOIN item_types it ON adr.item_type_id = it.id
        ORDER BY adr.sort_order ASC, adr.id ASC`,
    );

    res.json({ success: true, data: result.rows });
  } catch (error) {
    console.error("Get auto detect rules error:", error);
    res
      .status(500)
      .json({ success: false, error: "Failed to fetch auto detect rules" });
  }
};

export const createAutoDetectRule = async (req: AuthRequest, res: Response) => {
  try {
    const {
      item_type_id,
      display_name,
      prompt_hint,
      exclude_hint,
      enabled = true,
      confidence_threshold = 0.7,
      sort_order = 0,
    } = req.body;

    const trimmedDisplayName =
      typeof display_name === "string" ? display_name.trim() : "";
    const parsedThreshold = parseThreshold(confidence_threshold);

    if (!trimmedDisplayName) {
      return res
        .status(400)
        .json({ success: false, error: "Missing display_name" });
    }

    if (parsedThreshold === null) {
      return res
        .status(400)
        .json({ success: false, error: "Invalid confidence threshold" });
    }

    const itemType = await resolveRuleItemType({
      itemTypeId: item_type_id ? Number(item_type_id) : null,
      displayName: trimmedDisplayName,
    });
    if (!itemType) {
      return res
        .status(400)
        .json({ success: false, error: "Item type not found or inactive" });
    }

    const result = await query(
      `INSERT INTO auto_detect_rules (
         item_type_id,
         display_name,
         prompt_hint,
         exclude_hint,
         enabled,
         confidence_threshold,
         sort_order
       )
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       RETURNING id`,
      [
        itemType.id,
        trimmedDisplayName,
        typeof prompt_hint === "string" ? prompt_hint.trim() : null,
        typeof exclude_hint === "string" ? exclude_hint.trim() : null,
        Boolean(enabled),
        parsedThreshold,
        parseSortOrder(sort_order),
      ],
    );

    const detail = await getRuleDetailById(result.rows[0].id);
    res.status(201).json({ success: true, data: detail });
  } catch (error: any) {
    if (error?.code === "23505") {
      return res
        .status(400)
        .json({ success: false, error: "Auto detect rule already exists" });
    }

    console.error("Create auto detect rule error:", error);
    res
      .status(500)
      .json({ success: false, error: "Failed to create auto detect rule" });
  }
};

export const updateAutoDetectRule = async (req: AuthRequest, res: Response) => {
  try {
    const ruleId = Number(req.params.id);
    const {
      item_type_id,
      display_name,
      prompt_hint,
      exclude_hint,
      enabled,
      confidence_threshold,
      sort_order,
    } = req.body;

    const trimmedDisplayName =
      typeof display_name === "string" ? display_name.trim() : "";
    const parsedThreshold = parseThreshold(confidence_threshold);

    if (!ruleId || !trimmedDisplayName) {
      return res
        .status(400)
        .json({ success: false, error: "Missing required fields" });
    }

    if (parsedThreshold === null) {
      return res
        .status(400)
        .json({ success: false, error: "Invalid confidence threshold" });
    }

    const itemType = await resolveRuleItemType({
      itemTypeId: item_type_id ? Number(item_type_id) : null,
      displayName: trimmedDisplayName,
    });
    if (!itemType) {
      return res
        .status(400)
        .json({ success: false, error: "Item type not found or inactive" });
    }

    const result = await query(
      `UPDATE auto_detect_rules
          SET item_type_id = $1,
              display_name = $2,
              prompt_hint = $3,
              exclude_hint = $4,
              enabled = $5,
              confidence_threshold = $6,
              sort_order = $7,
              updated_at = CURRENT_TIMESTAMP
        WHERE id = $8
      RETURNING id`,
      [
        itemType.id,
        trimmedDisplayName,
        typeof prompt_hint === "string" ? prompt_hint.trim() : null,
        typeof exclude_hint === "string" ? exclude_hint.trim() : null,
        Boolean(enabled),
        parsedThreshold,
        parseSortOrder(sort_order),
        ruleId,
      ],
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ success: false, error: "Rule not found" });
    }

    const detail = await getRuleDetailById(ruleId);
    res.json({ success: true, data: detail });
  } catch (error: any) {
    if (error?.code === "23505") {
      return res
        .status(400)
        .json({ success: false, error: "Auto detect rule already exists" });
    }

    console.error("Update auto detect rule error:", error);
    res
      .status(500)
      .json({ success: false, error: "Failed to update auto detect rule" });
  }
};

export const deleteAutoDetectRule = async (req: AuthRequest, res: Response) => {
  try {
    const result = await query(
      `DELETE FROM auto_detect_rules
        WHERE id = $1
      RETURNING id`,
      [req.params.id],
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ success: false, error: "Rule not found" });
    }

    res.json({ success: true, message: "Rule deleted" });
  } catch (error) {
    console.error("Delete auto detect rule error:", error);
    res
      .status(500)
      .json({ success: false, error: "Failed to delete auto detect rule" });
  }
};
