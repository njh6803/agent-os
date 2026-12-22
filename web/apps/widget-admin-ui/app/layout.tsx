import type { Metadata } from "next";
import type { ReactNode } from "react";
import { WidgetAdminScreen } from "../components/pages/WidgetAdminScreen";

export const metadata: Metadata = {
  title: "위젯 관리 화면",
};

export default function RootLayout({ children }: { readonly children: ReactNode }) {
  return (
    <html lang="ko">
      <body>
        <WidgetAdminScreen>{children}</WidgetAdminScreen>
      </body>
    </html>
  );
}
