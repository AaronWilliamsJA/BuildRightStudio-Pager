export const isAdminRole = (role) => {
  return role === "Supervisor" || role === "Radio Operator" || role === "Command Staff";
};

export const hasDashboardAccess = (role) => {
  return isAdminRole(role);
};
