import { query } from "./database";
import bcrypt from "bcryptjs";

const seedData = async () => {
  console.log("Seeding database...");

  const hashedPassword = await bcrypt.hash("admin123", 10);
  await query(
    `INSERT INTO users (username, email, password_hash, role)
     VALUES ($1, $2, $3, $4)
     ON CONFLICT (username) DO NOTHING`,
    ["admin", "admin@example.com", hashedPassword, "admin"],
  );

  const hashedUserPassword = await bcrypt.hash("user123", 10);
  await query(
    `INSERT INTO users (username, email, password_hash, role)
     VALUES ($1, $2, $3, $4)
     ON CONFLICT (username) DO NOTHING`,
    ["user", "user@example.com", hashedUserPassword, "user"],
  );

  const itemTypes = [
    { name: "钥匙", icon: "key", color: "#f59e0b" },
    { name: "眼镜", icon: "eye", color: "#3b82f6" },
    { name: "遥控器", icon: "control", color: "#8b5cf6" },
    { name: "手机", icon: "mobile", color: "#10b981" },
    { name: "钱包", icon: "wallet", color: "#ec4899" },
    { name: "证件", icon: "idcard", color: "#06b6d4" },
    { name: "背包", icon: "bag", color: "#f97316" },
    { name: "其他", icon: "box", color: "#6b7280" },
  ];

  for (const type of itemTypes) {
    await query(
      `INSERT INTO item_types (name, icon, color, description)
       VALUES ($1, $2, $3, $4)
       ON CONFLICT (name) DO NOTHING`,
      [type.name, type.icon, type.color, `${type.name}类物品`],
    );
  }

  const configs = [
    {
      key: "recognition_threshold",
      value: "0.7",
      value_type: "number",
      description: "识别置信度阈值",
      category: "recognition",
    },
    {
      key: "data_retention_days",
      value: "90",
      value_type: "number",
      description: "数据保留天数",
      category: "data",
    },
    {
      key: "alert_enabled",
      value: "true",
      value_type: "boolean",
      description: "是否启用告警",
      category: "notification",
    },
    {
      key: "heartbeat_interval",
      value: "30",
      value_type: "number",
      description: "心跳间隔(秒)",
      category: "camera",
    },
    {
      key: "max_cameras",
      value: "20",
      value_type: "number",
      description: "最大摄像头数量",
      category: "camera",
    },
  ];

  for (const cfg of configs) {
    await query(
      `INSERT INTO system_configs (key, value, value_type, description, category)
       VALUES ($1, $2, $3, $4, $5)
       ON CONFLICT (key) DO NOTHING`,
      [cfg.key, cfg.value, cfg.value_type, cfg.description, cfg.category],
    );
  }

  const phoneType = await query(
    `SELECT id
       FROM item_types
      WHERE name = $1
      LIMIT 1`,
    ["手机"],
  );

  if (phoneType.rows.length > 0) {
    await query(
      `INSERT INTO auto_detect_rules (
         item_type_id,
         display_name,
         prompt_hint,
         exclude_hint,
         enabled,
         confidence_threshold,
         sort_order
       )
       VALUES ($1, $2, $3, $4, true, $5, $6)
       ON CONFLICT (item_type_id, display_name) DO NOTHING`,
      [
        phoneType.rows[0].id,
        "手机",
        "只识别画面中清晰可见的手机、智能手机或手机背面",
        "不要把手机壳图案、手机包装盒、纯手机图片海报识别成手机",
        0.7,
        10,
      ],
    );
  }

  console.log("Database seeding completed!");
};

export default seedData;

if (require.main === module) {
  seedData()
    .then(() => process.exit(0))
    .catch((err) => {
      console.error("Seeding failed:", err);
      process.exit(1);
    });
}
