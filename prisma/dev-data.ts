import { RequestCategory, RequestStatus, ShiftType } from "../src/generated/prisma/enums";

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

const sampleTime = (minutes: number) => new Date(Date.UTC(2026, 10, 26, 8, minutes));

export const demoRequests = [
  {
    id: "6a417d01-a4fa-4bf2-94f2-0c93f51f1001",
    requesterUsername: demoNurses[0].username,
    category: RequestCategory.LEAVE,
    body: "برای روز شنبه به دلیل مراجعهٔ پزشکی درخواست مرخصی دارم.",
    status: RequestStatus.PENDING,
    createdAt: sampleTime(0),
    decidedAt: null,
  },
  {
    id: "6a417d01-a4fa-4bf2-94f2-0c93f51f1002",
    requesterUsername: demoNurses[1].username,
    category: RequestCategory.SHIFT_SWAP,
    body: "درخواست دارم شیفت عصر سه‌شنبه را با شیفت روز چهارشنبه جابه‌جا کنم.",
    status: RequestStatus.APPROVED,
    createdAt: sampleTime(1),
    decidedAt: sampleTime(30),
  },
  {
    id: "6a417d01-a4fa-4bf2-94f2-0c93f51f1003",
    requesterUsername: demoNurses[2].username,
    category: RequestCategory.OVERTIME,
    body: "برای تحویل بیماران در شیفت پنجشنبه دو ساعت اضافه‌کاری درخواست دارم.",
    status: RequestStatus.REJECTED,
    createdAt: sampleTime(2),
    decidedAt: sampleTime(31),
  },
  {
    id: "6a417d01-a4fa-4bf2-94f2-0c93f51f1004",
    requesterUsername: demoNurses[0].username,
    category: RequestCategory.DEPARTMENT_TRANSFER,
    body: "برای ماه آینده درخواست انتقال به بخش داخلی را دارم.",
    status: RequestStatus.PENDING,
    createdAt: sampleTime(3),
    decidedAt: null,
  },
];

const categoryLabels = {
  LEAVE: "مرخصی",
  SHIFT_SWAP: "جابه‌جایی شیفت",
  OVERTIME: "اضافه‌کاری",
  DEPARTMENT_TRANSFER: "انتقال بخش",
};
const statusLabels = { PENDING: "ثبت شد", APPROVED: "تأیید شد", REJECTED: "رد شد" };
const notificationId = (number: number) => `ca9e8c73-a237-46c1-8c45-aa6a75e4${String(number).padStart(4, "0")}`;

const unreadCount = 11;
const persianNumber = new Intl.NumberFormat("fa-IR");
// Include a read message and a previously read message in Deleted.
const headNurseNotifications = Array.from({ length: unreadCount + 2 }, (_, index) => {
  const number = persianNumber.format(index + 1);
  return {
    id: notificationId(index + 1),
    recipientUsername: headNurse.username,
    requestId: null,
    summary: `پیام آزمایشی ${number}`,
    body: `این پیام نمونهٔ شمارهٔ ${number} برای آزمایش مرکز اعلان‌ها است.`,
    createdAt: sampleTime(40 + index),
    readAt: index >= unreadCount ? sampleTime(60 + index) : null,
    deletedAt: index === unreadCount + 1 ? sampleTime(80) : null,
  };
});

export const demoNotifications = [
  ...headNurseNotifications,
  ...demoRequests.map((request, index) => {
    const summary = `درخواست ${categoryLabels[request.category]} شما ${statusLabels[request.status]}.`;
    return {
      id: notificationId(headNurseNotifications.length + index + 1),
      recipientUsername: request.requesterUsername,
      requestId: request.id,
      summary,
      body: `${summary}\n\nمتن درخواست: ${request.body}`,
      createdAt: request.decidedAt ?? request.createdAt,
      readAt: null,
      deletedAt: null,
    };
  }),
];
