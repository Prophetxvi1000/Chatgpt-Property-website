import type { Metadata } from "next";
import "maplibre-gl/dist/maplibre-gl.css";
import "./globals.css";

export const metadata: Metadata = {
  title: "Għar Malta | Property map for Malta & Gozo",
  description: "Explore 50 fictional property listings across Malta and Gozo on an interactive map.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en-MT"><body>{children}</body></html>;
}
