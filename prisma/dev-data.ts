import { ShiftType } from "../src/generated/prisma/enums";

export const headNurse = {
  username: "demo-head-nurse",
  fullName: "نگار احمدی",
};

export const demoNurses = [
  {
    username: "demo-nurse-1",
    fullName: "مریم حسینی",
    employeeNumber: "DEMO-001",
    shifts: [
      { day: 1, shiftType: ShiftType.DAY },
      { day: 2, shiftType: ShiftType.DAY },
      { day: 3, shiftType: ShiftType.OFF },
    ],
  },
  {
    username: "demo-nurse-2",
    fullName: "سارا محمدی",
    employeeNumber: "DEMO-002",
    shifts: [
      { day: 1, shiftType: ShiftType.EVENING },
      { day: 4, shiftType: ShiftType.NIGHT },
      { day: 5, shiftType: ShiftType.OFF },
    ],
  },
  {
    username: "demo-nurse-3",
    fullName: "علی رضایی",
    employeeNumber: "DEMO-003",
    shifts: [
      { day: 2, shiftType: ShiftType.LEAVE },
      { day: 3, shiftType: ShiftType.EVENING },
      { day: 5, shiftType: ShiftType.NIGHT },
    ],
  },
];
