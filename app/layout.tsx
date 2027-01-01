import type { Metadata, Viewport } from "next";
import "./globals.css";
import PwaRegister from "./pwa-register";

export const metadata: Metadata = {
  title: "CongoLingua Community",
  description: "Collectez et documentez des données linguistiques pour construire une intelligence artificielle congolaise.",
  applicationName: "CongoLingua Community",
  icons: {
    icon: "/logo-congolingua.png",
    shortcut: "/logo-congolingua.png",
    apple: "/logo-congolingua.png",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#0d6efd",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="fr">
      <body>
        <PwaRegister />
        {children}
      </body>
    </html>
  );
}
