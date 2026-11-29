import { useEffect, useState } from "react";

export type Greeting = "Good morning" | "Good afternoon" | "Good evening";

export function formatCityTime(date: Date, timeZone: string): string | null {
  try {
    return new Intl.DateTimeFormat("en", {
      timeZone,
      hour: "numeric",
      minute: "2-digit",
    }).format(date);
  } catch {
    return null;
  }
}

function localHour(date: Date, timeZone: string): number | null {
  try {
    const hour = new Intl.DateTimeFormat("en", {
      timeZone,
      hour: "numeric",
      hourCycle: "h23",
    })
      .formatToParts(date)
      .find((part) => part.type === "hour")?.value;
    return hour === undefined ? null : Number(hour);
  } catch {
    return null;
  }
}

export function greetingFor(date: Date, timeZone: string): Greeting {
  const hour = localHour(date, timeZone) ?? date.getHours();
  if (hour >= 5 && hour < 12) return "Good morning";
  if (hour >= 12 && hour < 18) return "Good afternoon";
  return "Good evening";
}

/** The current time, refreshed at each minute boundary. */
export function useMinuteClock(): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const schedule = () => {
      const current = new Date();
      timer = setTimeout(
        () => {
          setNow(new Date());
          schedule();
        },
        60_000 - (current.getTime() % 60_000),
      );
    };
    schedule();
    return () => clearTimeout(timer);
  }, []);
  return now;
}
