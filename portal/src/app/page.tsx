import { redirect } from "next/navigation";

// proxy.ts routes signed-in users to their home; this is the signed-out fallback.
export default function Home() {
  redirect("/login");
}
