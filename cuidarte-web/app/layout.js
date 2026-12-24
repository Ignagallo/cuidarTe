// cuidarte-web/app/layout.js
import "./globals.css";

export const metadata = {
  title: "Cuidarte",
  description: "Aplicación de Cuidarte para clientes, profesionales y administradores.",
  icons: {
    icon: [
      { url: "/favicon.png?v=4", sizes: "32x32", type: "image/png" },
      { url: "/favicon-192.png", sizes: "192x192", type: "image/png" },
    ],
    apple: [{ url: "/apple-touch-icon.png", sizes: "180x180", type: "image/png" }],
  },
};

export default function RootLayout({ children }) {
  return (
    <html lang="es-AR">
      <body className="antialiased">
        {children}
      </body>
    </html>
  );
}
