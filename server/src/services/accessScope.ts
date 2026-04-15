import { query } from "../config/database";

export interface AuthUserScope {
  id: number;
  role: string;
}

export const isAdminUser = (user?: AuthUserScope | null) =>
  user?.role === "admin";

export const getAccessibleCameraIds = async (user: AuthUserScope) => {
  if (isAdminUser(user)) {
    return null;
  }

  const result = await query(
    `SELECT camera_id
       FROM user_camera_permissions
      WHERE user_id = $1 AND can_view = true`,
    [user.id],
  );

  return result.rows.map((row: { camera_id: number }) => row.camera_id);
};

export const appendCameraScope = (
  user: AuthUserScope,
  cameraColumn: string,
  whereConditions: string[],
  params: any[],
  paramIndex: number,
  accessibleCameraIds: number[] | null,
) => {
  if (isAdminUser(user) || accessibleCameraIds === null) {
    return paramIndex;
  }

  if (accessibleCameraIds.length === 0) {
    whereConditions.push("1 = 0");
    return paramIndex;
  }

  whereConditions.push(`${cameraColumn} = ANY($${paramIndex})`);
  params.push(accessibleCameraIds);
  return paramIndex + 1;
};
