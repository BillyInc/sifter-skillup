import { canGuideStudents, canManageStudents, seatRoleLabel } from "./adminSeat";
import { readFileSync } from "fs";
import { join } from "path";

const server = readFileSync(join(__dirname, "../../backend/routes/provisioning_routes.py"), "utf8");
const serverRoles = (name: string) => [...(new RegExp(`${name}\\s*=\\s*([\\s\\S]*?)\\)`).exec(server)?.[1] ?? "").matchAll(/"([a-z_]+)"/g)].map((match) => match[1]);

it("allows exactly the roles the server allows", () => {
  const all = ["owner", "institution_admin", "admin", "educator", "provisioning_manager", "counsellor", "course_advisor", "hod", "dean", "admissions_officer", "data_viewer"];
  const manage = serverRoles("PROVISIONING_WRITE_ROLES");
  expect(manage).toContain("owner");
  expect(all.filter((role) => canManageStudents({ role })).sort()).toEqual([...manage].sort());
  expect(all.filter((role) => canGuideStudents({ role })).sort()).toEqual([...new Set([...manage, ...serverRoles("GUIDANCE_WRITE_ROLES")])].sort());
});

it("leaves the decision to the server when the role is not known", () => {
  expect(canManageStudents({ role: undefined })).toBe(true);
  expect(canGuideStudents(null)).toBe(true);
});

it("names roles in plain words", () => {
  expect(["owner", "data_viewer", "institution_admin", null].map((role) => seatRoleLabel(role))).toEqual(["owner", "viewer", "institution admin", ""]);
});
