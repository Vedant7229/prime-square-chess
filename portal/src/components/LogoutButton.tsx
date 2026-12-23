import { LogOut } from "lucide-react";
import { logout } from "@/app/login/actions";

export default function LogoutButton({ className = "btn-secondary" }: { className?: string }) {
  return (
    <form action={logout}>
      <button type="submit" className={className}>
        <LogOut size={16} /> Sign out
      </button>
    </form>
  );
}
