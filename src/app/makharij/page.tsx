"use client";
import MakharijMap from "@/components/MakharijMap";
import { useLang } from "@/lib/i18n";

export default function Page() {
  const { t } = useLang();
  return (
    <div className="pt-8">
      <h1 className="text-3xl font-bold">{t("makharijTitle")}</h1>
      <p className="mb-6 text-muted">{t("makharijSub")}</p>
      <MakharijMap />
    </div>
  );
}
