import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";

interface UpcomingSchedule {
  id: string;
  date: string;
  sessionName: string;
  startTime: string;
  endTime: string;
  instructorName: string;
  carPlate: string;
  status: string;
}

interface UpcomingScheduleCardProps {
  schedules: UpcomingSchedule[];
}

export function UpcomingScheduleCard({ schedules }: UpcomingScheduleCardProps) {
  if (schedules.length === 0) {
    return (
      <Card>
        <CardContent className="p-4 text-center text-muted-foreground">
          Tidak ada jadwal upcoming
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-3">
      {schedules.map((schedule) => (
        <Card key={schedule.id}>
          <CardHeader className="p-4 pb-2">
            <div className="flex items-center justify-between">
              <CardTitle className="text-base">{schedule.sessionName}</CardTitle>
              <Badge variant="default">{schedule.status}</Badge>
            </div>
          </CardHeader>
          <CardContent className="p-4 pt-2">
            <div className="grid grid-cols-2 gap-2 text-sm">
              <div>
                <p className="text-muted-foreground">Tanggal</p>
                <p className="font-medium">{schedule.date}</p>
              </div>
              <div>
                <p className="text-muted-foreground">Waktu</p>
                <p className="font-medium">
                  {schedule.startTime} - {schedule.endTime}
                </p>
              </div>
              <div>
                <p className="text-muted-foreground">Instruktur</p>
                <p className="font-medium">{schedule.instructorName}</p>
              </div>
              <div>
                <p className="text-muted-foreground">Mobil</p>
                <p className="font-medium">{schedule.carPlate}</p>
              </div>
            </div>
          </CardContent>
        </Card>
      ))}
    </div>
  );
}