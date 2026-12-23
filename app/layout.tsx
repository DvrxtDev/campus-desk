import "./globals.css";
import "./portal.css";
import "./places.css";
import "./management.css";

export const metadata = {
  title: "Campus Lost & Found System",
  description:
    "Browse found items, submit ownership details and track campus pickups.",
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
