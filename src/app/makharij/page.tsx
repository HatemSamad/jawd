"use client";
import MakharijMap from "@/components/MakharijMap";
import { useLang } from "@/lib/i18n";

export default function Page() {
  const { t } = useLang();
  return (
    <div className="pt-4">
      <div className="mb-3 flex flex-wrap items-baseline gap-x-3"><h1 className="text-2xl font-extrabold">{t("makharijTitle")}</h1><p className="text-sm text-lilac">{t("makharijSub")}</p></div>
      <MakharijMap />
    </div>
  );
}
