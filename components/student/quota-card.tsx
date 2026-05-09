import { Card, CardContent } from "@/components/ui/card";

interface QuotaCardProps {
  remainingSessions: number | null;
  isUnlimited: boolean;
  packageName?: string;
}

export function QuotaCard({
  remainingSessions,
  isUnlimited,
  packageName = "Paket Reguler",
}: QuotaCardProps) {
  return (
    <Card className="bg-primary/5 border-primary/20">
      <CardContent className="p-4">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-sm text-muted-foreground">Sisa Sesi</p>
            <p className="text-3xl font-bold text-primary">
              {isUnlimited ? (
                <span className="text-green-600 dark:text-green-400">
                  Unlimited
                </span>
              ) : (
                remainingSessions ?? 0
              )}
            </p>
          </div>
          <div className="text-right">
            <p className="text-sm font-medium">{packageName}</p>
            <p className="text-xs text-muted-foreground">Paket Aktif</p>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}