"use client";

import { createContext } from "react";

const AdminAuthContext = createContext({
  isSuperadmin: false,
  features: { honorarios: false },
  registerUnsavedForm: () => {},
  notify: () => {},
});

export default AdminAuthContext;
