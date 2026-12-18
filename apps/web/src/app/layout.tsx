import "./style.css";
export const metadata = { title: "HomeLog · Домашній каталог" };
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="uk">
      <body>{children}</body>
    </html>
  );
}
