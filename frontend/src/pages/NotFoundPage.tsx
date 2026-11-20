import { Link } from "react-router-dom";

export function NotFoundPage() {
  return (
    <div className="mx-auto max-w-3xl space-y-2">
      <h1 className="text-2xl font-semibold">ไม่พบหน้านี้</h1>
      <Link
        to="/"
        className="text-sm font-medium text-teal-700 underline dark:text-teal-300"
      >
        กลับหน้าภาพรวม
      </Link>
    </div>
  );
}
