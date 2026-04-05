import { useCallback, useEffect, useMemo, useRef, useState, useTransition } from "react";

import { MdOutlinePause, MdPlayArrow } from "react-icons/md";

import { formatDate } from "@/Common/utils";

import {
  CALENDAR_THEMES,
  CHART_HEIGHT,
  CHART_LAYOUT,
  MAP_CONTRIBUTION_QUARTILE_TO_LEVEL,
  SHORT_MONTHS,
  WEEKDAY_LABELS,
  WEEKDAY_ROWS,
} from "./consts";
import {
  CalendarContainer,
  ChartArea,
  Controls,
  EmptyState,
  Legend,
  LegendColor,
  PlayButton,
  ScrollArea,
  ThemePillButton,
  ThemePills,
  YearButton,
  YearButtons,
} from "./GithubCalendarElements";
import { TGithubContributionYearData } from "./services";

const { CELL_SIZE, DAY_STEP, WEEK_STEP, LABEL_OFFSET_X, LABEL_OFFSET_Y, YEAR_GAP_WEEKS, VIRTUAL_OVERSCAN_WEEKS } =
  CHART_LAYOUT;

const YEAR_LABEL_Y = CHART_HEIGHT + 30;
const SVG_BOTTOM_SPACE = 44;

type TChartDay = {
  lvl: number;
  cnt: number;
  date: string;
};

type TMonthLabel = {
  name: string;
  wi: number;
};

type TContributionChartData = {
  weeks: TChartDay[][];
  monthLabels: TMonthLabel[];
  yearStartWeek: Record<number, number>;
  years: number[];
  width: number;
};

type TWeekViewport = {
  startWeek: number;
  endWeek: number;
};

function weekX(index: number) {
  return LABEL_OFFSET_X + index * WEEK_STEP;
}

function getTooltipText(count: number, date: string) {
  const suffix = count === 1 ? "" : "s";
  return `${count} contribution${suffix} on ${formatDate(date)}`;
}

function TooltipRect({ x, y, count, date }: { x: number; y: number; count: number; date: string }) {
  return (
    <rect
      x={x}
      y={y}
      width={CELL_SIZE}
      height={CELL_SIZE}
      fill="transparent"
    >
      <title>{getTooltipText(count, date)}</title>
    </rect>
  );
}

function HeatCell({
  x,
  y,
  lvl,
  count,
  date,
  palette,
}: {
  x: number;
  y: number;
  lvl: number;
  count: number;
  date: string;
  palette: string[];
}) {
  return (
    <rect
      x={x}
      y={y}
      width={CELL_SIZE}
      height={CELL_SIZE}
      rx={2}
      fill={palette[lvl]}
      style={{ transition: "fill .35s" }}
    >
      <title>{getTooltipText(count, date)}</title>
    </rect>
  );
}

function ForestCell({
  x,
  y,
  lvl,
  count,
  date,
  palette,
}: {
  x: number;
  y: number;
  lvl: number;
  count: number;
  date: string;
  palette: string[];
}) {
  const cx = x + CELL_SIZE / 2;
  const baseY = y + CELL_SIZE;

  if (lvl === 0) {
    return (
      <g>
        <circle
          cx={cx}
          cy={baseY - 1.5}
          r={1.5}
          fill={palette[0]}
        />
        <TooltipRect
          x={x}
          y={y}
          count={count}
          date={date}
        />
      </g>
    );
  }

  const treeHeight = [0, 6, 8, 10, 12][lvl];
  const treeWidth = [0, 6, 7, 9, 11][lvl];

  return (
    <g>
      <rect
        x={cx - 1}
        y={baseY - 2}
        width={2}
        height={2}
        fill="var(--color-font)"
        opacity={0.35}
      />
      <polygon
        points={`${cx},${baseY - treeHeight} ${cx - treeWidth / 2},${baseY - 2} ${cx + treeWidth / 2},${baseY - 2}`}
        fill={palette[lvl]}
      />
      {lvl >= 3 ? (
        <polygon
          points={`${cx},${baseY - treeHeight - 1} ${cx - treeWidth * 0.33},${baseY - treeHeight * 0.55} ${cx + treeWidth * 0.33},${baseY - treeHeight * 0.55}`}
          fill={palette[lvl]}
          opacity={0.85}
        />
      ) : null}
      <TooltipRect
        x={x}
        y={y}
        count={count}
        date={date}
      />
    </g>
  );
}

function GardenCell({
  x,
  y,
  lvl,
  count,
  date,
  palette,
}: {
  x: number;
  y: number;
  lvl: number;
  count: number;
  date: string;
  palette: string[];
}) {
  const cx = x + CELL_SIZE / 2;
  const cy = y + CELL_SIZE / 2;

  if (lvl === 0) {
    return (
      <g>
        <circle
          cx={cx}
          cy={cy}
          r={1.5}
          fill={palette[0]}
        />
        <TooltipRect
          x={x}
          y={y}
          count={count}
          date={date}
        />
      </g>
    );
  }

  const petalCount = [0, 4, 5, 6, 7][lvl];
  const petalRadius = [0, 1.2, 1.5, 1.8, 2.2][lvl];
  const petalDistance = [0, 1.9, 2.3, 2.8, 3.2][lvl];
  const centerRadius = [0, 1.0, 1.2, 1.4, 1.6][lvl];
  const centerColor = palette[Math.max(1, lvl - 1)];

  return (
    <g>
      {Array.from({ length: petalCount }).map((_, index) => {
        const angle = (index / petalCount) * Math.PI * 2;
        const px = cx + Math.cos(angle) * petalDistance;
        const py = cy + Math.sin(angle) * petalDistance;
        const rotation = (angle * 180) / Math.PI + 90;

        return (
          <ellipse
            key={index}
            cx={px}
            cy={py}
            rx={petalRadius}
            ry={petalRadius * 0.65}
            transform={`rotate(${rotation},${px},${py})`}
            fill={palette[lvl]}
          />
        );
      })}
      <circle
        cx={cx}
        cy={cy}
        r={centerRadius}
        fill={centerColor}
      />
      <TooltipRect
        x={x}
        y={y}
        count={count}
        date={date}
      />
    </g>
  );
}

function SkylineCell({
  x,
  y,
  lvl,
  count,
  date,
  palette,
}: {
  x: number;
  y: number;
  lvl: number;
  count: number;
  date: string;
  palette: string[];
}) {
  const groundY = y + CELL_SIZE;

  if (lvl === 0) {
    return (
      <g>
        <rect
          x={x}
          y={groundY - 1}
          width={CELL_SIZE}
          height={1}
          fill={palette[0]}
        />
        <TooltipRect
          x={x}
          y={y}
          count={count}
          date={date}
        />
      </g>
    );
  }

  const buildingHeight = [0, 4, 6, 8, 11][lvl];
  const buildingX = x + 1;
  const buildingY = groundY - buildingHeight;
  const buildingWidth = CELL_SIZE - 2;
  const windowRows = Math.floor(buildingHeight / 3.5);
  const windowColor = palette[Math.min(4, lvl + 1)];

  return (
    <g>
      <rect
        x={buildingX}
        y={buildingY}
        width={buildingWidth}
        height={buildingHeight}
        fill={palette[lvl]}
      />
      {Array.from({ length: windowRows }).map((_, row) => (
        <rect
          key={row}
          x={buildingX + 2}
          y={buildingY + 1.5 + row * 3.5}
          width={2.5}
          height={2}
          fill={windowColor}
          opacity={0.75}
        />
      ))}
      {lvl === 4 ? (
        <rect
          x={buildingX + buildingWidth / 2 - 0.5}
          y={buildingY - 3}
          width={1}
          height={3}
          fill={palette[lvl]}
        />
      ) : null}
      <TooltipRect
        x={x}
        y={y}
        count={count}
        date={date}
      />
    </g>
  );
}

function getChartData(yearlyData: TGithubContributionYearData[]): TContributionChartData {
  const years = [...yearlyData].sort((a, b) => a.year - b.year);

  const weeks: TChartDay[][] = [];
  const monthLabels: TMonthLabel[] = [];
  const yearStartWeek: Record<number, number> = {};

  years.forEach((yearlyCalendar, yearIndex) => {
    if (yearIndex > 0 && YEAR_GAP_WEEKS > 0 && weeks.length > 0) {
      const previousLastWeek = weeks[weeks.length - 1];
      const fillerDate = previousLastWeek[previousLastWeek.length - 1]?.date ?? `${yearlyCalendar.year}-01-01`;

      for (let gapWeek = 0; gapWeek < YEAR_GAP_WEEKS; gapWeek += 1) {
        weeks.push(
          Array.from({ length: 7 }, () => ({
            lvl: -1,
            cnt: 0,
            date: fillerDate,
          }))
        );
      }
    }

    yearStartWeek[yearlyCalendar.year] = weeks.length;

    const monthSeen = new Set<string>();

    for (const week of yearlyCalendar.contributionCalendar.weeks) {
      const mappedDays = week.contributionDays.map((day) => {
        const date = new Date(day.date);

        if (date.getFullYear() === yearlyCalendar.year) {
          const monthKey = `${yearlyCalendar.year}-${date.getMonth()}`;

          if (!monthSeen.has(monthKey)) {
            monthSeen.add(monthKey);
            monthLabels.push({
              name: SHORT_MONTHS[date.getMonth()],
              wi: weeks.length,
            });
          }
        }

        return {
          lvl: MAP_CONTRIBUTION_QUARTILE_TO_LEVEL[day.contributionLevel],
          cnt: day.contributionCount,
          date: day.date,
        };
      });

      if (!mappedDays.length) {
        continue;
      }

      if (mappedDays.length < 7) {
        const lastDay = mappedDays[mappedDays.length - 1];

        while (mappedDays.length < 7) {
          mappedDays.push({
            lvl: 0,
            cnt: 0,
            date: lastDay.date,
          });
        }
      }

      weeks.push(mappedDays);
    }
  });

  return {
    years: years.map((item) => item.year),
    weeks,
    monthLabels,
    yearStartWeek,
    width: LABEL_OFFSET_X + weeks.length * WEEK_STEP,
  };
}

function getLineColor(active: boolean, accentColor: string) {
  return active ? accentColor : "var(--color-github-calendar-cell-outline)";
}

function getVisibleWeekRange({
  scrollLeft,
  clientWidth,
  totalWeeks,
}: {
  scrollLeft: number;
  clientWidth: number;
  totalWeeks: number;
}): TWeekViewport {
  if (totalWeeks <= 0) {
    return {
      startWeek: 0,
      endWeek: 0,
    };
  }

  const leftWeek = Math.floor((scrollLeft - LABEL_OFFSET_X) / WEEK_STEP);
  const rightWeek = Math.ceil((scrollLeft + clientWidth - LABEL_OFFSET_X) / WEEK_STEP);

  const startWeek = Math.max(0, leftWeek - VIRTUAL_OVERSCAN_WEEKS);
  const endWeek = Math.min(totalWeeks - 1, rightWeek + VIRTUAL_OVERSCAN_WEEKS);

  return {
    startWeek,
    endWeek: Math.max(startWeek, endWeek),
  };
}

export function GithubCalendar({ yearlyCalendars }: { yearlyCalendars: TGithubContributionYearData[] }) {
  const [themeIndex, setThemeIndex] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [activeYear, setActiveYear] = useState<number | null>(null);
  const [, startThemeTransition] = useTransition();
  const [isDark, setIsDark] = useState(() => {
    if (typeof window === "undefined") {
      return true;
    }

    return window.matchMedia("(prefers-color-scheme: dark)").matches;
  });
  const [weekViewport, setWeekViewport] = useState<TWeekViewport>({
    startWeek: 0,
    endWeek: 0,
  });

  const scrollRef = useRef<HTMLDivElement | null>(null);
  const animationRef = useRef<number | null>(null);
  const activeYearRef = useRef<number | null>(null);
  const scrollRafRef = useRef<number | null>(null);

  useEffect(() => {
    if (typeof window === "undefined") {
      return undefined;
    }

    const mediaQuery = window.matchMedia("(prefers-color-scheme: dark)");
    const onChange = (event: MediaQueryListEvent) => {
      setIsDark(event.matches);
    };

    mediaQuery.addEventListener("change", onChange);

    return () => {
      mediaQuery.removeEventListener("change", onChange);
    };
  }, []);

  const chartData = useMemo(() => getChartData(yearlyCalendars), [yearlyCalendars]);

  useEffect(() => {
    const element = scrollRef.current;

    if (!element) {
      return;
    }

    setWeekViewport(
      getVisibleWeekRange({
        scrollLeft: element.scrollLeft,
        clientWidth: element.clientWidth,
        totalWeeks: chartData.weeks.length,
      })
    );
  }, [chartData.weeks.length]);

  useEffect(() => {
    const latestYear = chartData.years[chartData.years.length - 1] ?? null;
    setActiveYear(latestYear);
    activeYearRef.current = latestYear;
  }, [chartData.years]);

  useEffect(() => {
    const element = scrollRef.current;

    if (!element || !chartData.weeks.length) {
      return undefined;
    }

    const raf = requestAnimationFrame(() => {
      const maxScrollLeft = Math.max(0, element.scrollWidth - element.clientWidth);
      element.scrollLeft = maxScrollLeft;

      setWeekViewport(
        getVisibleWeekRange({
          scrollLeft: element.scrollLeft,
          clientWidth: element.clientWidth,
          totalWeeks: chartData.weeks.length,
        })
      );
    });

    return () => cancelAnimationFrame(raf);
  }, [chartData.weeks.length]);

  const currentTheme = CALENDAR_THEMES[themeIndex];
  const palette = isDark ? currentTheme.dark : currentTheme.lite;
  const accentColor = palette[3];

  const scrollToYear = useCallback(
    (year: number) => {
      if (!scrollRef.current) {
        return;
      }

      const weekIndex = chartData.yearStartWeek[year] ?? 0;
      const target = Math.max(0, weekX(weekIndex) - LABEL_OFFSET_X - 4);

      scrollRef.current.scrollTo({
        left: target,
        behavior: "smooth",
      });

      setActiveYear(year);
      activeYearRef.current = year;
    },
    [chartData.yearStartWeek]
  );

  useEffect(() => {
    if (!playing) {
      if (animationRef.current) {
        cancelAnimationFrame(animationRef.current);
      }
      return undefined;
    }

    let previous = 0;

    const step = (time: number) => {
      if (time - previous >= 16) {
        const element = scrollRef.current;

        if (element) {
          element.scrollLeft += 0.85;

          if (element.scrollLeft >= element.scrollWidth - element.clientWidth - 1) {
            element.scrollLeft = 0;
          }
        }

        previous = time;
      }

      animationRef.current = requestAnimationFrame(step);
    };

    animationRef.current = requestAnimationFrame(step);

    return () => {
      if (animationRef.current) {
        cancelAnimationFrame(animationRef.current);
      }
    };
  }, [playing]);

  useEffect(() => {
    const element = scrollRef.current;

    if (!element) {
      return undefined;
    }

    const onScroll = () => {
      if (scrollRafRef.current !== null) {
        return;
      }

      scrollRafRef.current = requestAnimationFrame(() => {
        scrollRafRef.current = null;

        const left = element.scrollLeft;
        const viewport = getVisibleWeekRange({
          scrollLeft: left,
          clientWidth: element.clientWidth,
          totalWeeks: chartData.weeks.length,
        });

        setWeekViewport((current) => {
          if (current.startWeek === viewport.startWeek && current.endWeek === viewport.endWeek) {
            return current;
          }

          return viewport;
        });

        let found = chartData.years[0] ?? null;

        for (const year of chartData.years) {
          const yearStart = weekX(chartData.yearStartWeek[year] ?? 0) - LABEL_OFFSET_X - 4;

          if (left >= yearStart - WEEK_STEP * 8) {
            found = year;
          }
        }

        if (found !== activeYearRef.current) {
          activeYearRef.current = found;
          setActiveYear(found);
        }
      });
    };

    element.addEventListener("scroll", onScroll, { passive: true });

    return () => {
      element.removeEventListener("scroll", onScroll);

      if (scrollRafRef.current !== null) {
        cancelAnimationFrame(scrollRafRef.current);
        scrollRafRef.current = null;
      }
    };
  }, [chartData.years, chartData.yearStartWeek, chartData.weeks.length]);

  const cellRenderer = {
    heatmap: HeatCell,
    forest: ForestCell,
    garden: GardenCell,
    skyline: SkylineCell,
  }[currentTheme.key];

  const cells = useMemo(() => {
    const visibleCells: (JSX.Element | null)[] = [];

    for (let weekIndex = weekViewport.startWeek; weekIndex <= weekViewport.endWeek; weekIndex += 1) {
      const week = chartData.weeks[weekIndex];

      if (!week) {
        continue;
      }

      for (let dayIndex = 0; dayIndex < week.length; dayIndex += 1) {
        const day = week[dayIndex];

        if (day.lvl < 0) {
          continue;
        }

        const x = weekX(weekIndex);
        const y = LABEL_OFFSET_Y + dayIndex * DAY_STEP;

        visibleCells.push(
          <g key={`${weekIndex}-${dayIndex}-${day.date}`}>
            {cellRenderer({
              x,
              y,
              lvl: day.lvl,
              count: day.cnt,
              date: day.date,
              palette,
            })}
          </g>
        );
      }
    }

    return visibleCells;
  }, [chartData.weeks, cellRenderer, palette, weekViewport.endWeek, weekViewport.startWeek]);

  const monthLabels = chartData.monthLabels
    .filter((month) => month.wi >= weekViewport.startWeek - 2 && month.wi <= weekViewport.endWeek + 2)
    .map((month, index) => {
      return (
        <text
          key={`${month.name}-${index}`}
          x={weekX(month.wi) + 2}
          y={LABEL_OFFSET_Y - 5}
          fontFamily="'Courier New', monospace"
          fontSize={8}
          style={{ fill: "var(--color-font)", opacity: 0.7 }}
        >
          {month.name}
        </text>
      );
    });

  const weekdayLabels = WEEKDAY_LABELS.map((label, index) => {
    return (
      <text
        key={label}
        x={LABEL_OFFSET_X - 4}
        y={LABEL_OFFSET_Y + WEEKDAY_ROWS[index] * DAY_STEP + CELL_SIZE / 2}
        textAnchor="end"
        dominantBaseline="middle"
        fontFamily="'Courier New', monospace"
        fontSize={8}
        style={{ fill: "var(--color-font)", opacity: 0.7 }}
      >
        {label}
      </text>
    );
  });

  const yearLabels = chartData.years.map((year, index) => {
    const startIndex = chartData.yearStartWeek[year] ?? 0;
    const endIndex =
      index < chartData.years.length - 1
        ? chartData.yearStartWeek[chartData.years[index + 1]] ?? chartData.weeks.length
        : chartData.weeks.length;
    const centerX = weekX(startIndex) + ((endIndex - startIndex) * WEEK_STEP) / 2;

    return (
      <text
        key={year}
        x={centerX}
        y={YEAR_LABEL_Y}
        textAnchor="middle"
        fontFamily="'Courier New', monospace"
        fontSize={18}
        fontWeight={700}
        style={{
          fill: getLineColor(activeYear === year, accentColor),
          transition: "fill .4s",
        }}
      >
        {year}
      </text>
    );
  });

  if (!chartData.years.length) {
    return <EmptyState>No contribution data was found for this profile.</EmptyState>;
  }

  return (
    <CalendarContainer>
      <ThemePills>
        {CALENDAR_THEMES.map((theme, index) => {
          const themeAccent = (isDark ? theme.dark : theme.lite)[3];

          return (
            <ThemePillButton
              key={theme.key}
              $isActive={themeIndex === index}
              $accentColor={themeAccent}
              onClick={() => {
                startThemeTransition(() => {
                  setThemeIndex(index);
                });
              }}
            >
              {theme.label}
            </ThemePillButton>
          );
        })}
      </ThemePills>

      <ChartArea>
        <Legend>
          <span>less</span>
          {palette.map((color) => (
            <LegendColor
              key={color}
              $color={color}
            />
          ))}
          <span>more</span>
        </Legend>

        <ScrollArea ref={scrollRef}>
          <svg
            width={chartData.width}
            height={CHART_HEIGHT + SVG_BOTTOM_SPACE}
            style={{ display: "block", overflow: "visible" }}
          >
            {monthLabels}
            {weekdayLabels}
            {cells}
            {yearLabels}
          </svg>
        </ScrollArea>

        <Controls>
          <YearButtons>
            {chartData.years.map((year) => (
              <YearButton
                key={year}
                $isActive={activeYear === year}
                $accentColor={accentColor}
                onClick={() => scrollToYear(year)}
              >
                {year}
              </YearButton>
            ))}
          </YearButtons>

          <PlayButton
            $isPlaying={playing}
            $accentColor={accentColor}
            onClick={() => setPlaying((current) => !current)}
            aria-label={playing ? "Pause auto-scroll" : "Play auto-scroll"}
          >
            {playing ? <MdOutlinePause /> : <MdPlayArrow />}
          </PlayButton>
        </Controls>
      </ChartArea>
    </CalendarContainer>
  );
}
