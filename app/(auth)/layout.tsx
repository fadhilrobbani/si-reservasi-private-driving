import { redirect } from "next/navigation";

export default function AuthLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  // Auth pages don't need special layout
  return <div className="min-h-screen bg-background">{children}</div>;
}