import { COLOR_VARIANTS } from "@/Common/styles.config";
import { TContributionLevel } from "./services";

export const MAP_CONTRIBUTION_QUARTILE_TO_LEVEL: Record<TContributionLevel, number> = {
  NONE: 0,
  FIRST_QUARTILE: 1,
  SECOND_QUARTILE: 2,
  THIRD_QUARTILE: 3,
  FOURTH_QUARTILE: 4,
};

export const SHORT_MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
export const WEEKDAY_LABELS = ["Mon", "Wed", "Fri"] as const;
export const WEEKDAY_ROWS = [1, 3, 5] as const;

export const CHART_LAYOUT = {
  CELL_SIZE: 11,
  DAY_GAP: 2,
  DAY_STEP: 13,
  WEEK_STEP: 14,
  YEAR_GAP_WEEKS: 1,
  VIRTUAL_OVERSCAN_WEEKS: 10,
  LABEL_OFFSET_X: 30,
  LABEL_OFFSET_Y: 20,
} as const;

export const CHART_HEIGHT = CHART_LAYOUT.LABEL_OFFSET_Y + 7 * CHART_LAYOUT.DAY_STEP;

type TPalette = [string, string, string, string, string];

const cssVar = (variant: (typeof COLOR_VARIANTS)[keyof typeof COLOR_VARIANTS]) => `var(${variant})`;

const HEATMAP_PALETTE: TPalette = [
  cssVar(COLOR_VARIANTS["github-calendar-day-bg"]),
  cssVar(COLOR_VARIANTS["github-calendar-day-bg-l1"]),
  cssVar(COLOR_VARIANTS["github-calendar-day-bg-l2"]),
  cssVar(COLOR_VARIANTS["github-calendar-day-bg-l3"]),
  cssVar(COLOR_VARIANTS["github-calendar-day-bg-l4"]),
];

const FOREST_PALETTE: TPalette = [
  cssVar(COLOR_VARIANTS["github-calendar-day-bg"]),
  cssVar(COLOR_VARIANTS["primary-background"]),
  cssVar(COLOR_VARIANTS["github-calendar-day-bg-l2"]),
  cssVar(COLOR_VARIANTS["github-calendar-day-bg-l3"]),
  cssVar(COLOR_VARIANTS.primary),
];

const GARDEN_PALETTE: TPalette = [
  cssVar(COLOR_VARIANTS["github-calendar-day-bg"]),
  cssVar(COLOR_VARIANTS["github-calendar-day-bg-l1"]),
  cssVar(COLOR_VARIANTS["primary-light-2"]),
  cssVar(COLOR_VARIANTS["primary-light-1"]),
  cssVar(COLOR_VARIANTS.primary),
];

const SKYLINE_PALETTE: TPalette = [
  cssVar(COLOR_VARIANTS["github-calendar-day-bg"]),
  cssVar(COLOR_VARIANTS["primary-background"]),
  cssVar(COLOR_VARIANTS["github-calendar-day-bg-l2"]),
  cssVar(COLOR_VARIANTS["primary-light-2"]),
  cssVar(COLOR_VARIANTS["primary-light-1"]),
];

export type TCalendarTheme = {
  key: "heatmap" | "forest" | "garden" | "skyline";
  label: string;
  dark: TPalette;
  lite: TPalette;
};

export const CALENDAR_THEMES: TCalendarTheme[] = [
  {
    key: "heatmap",
    label: "Heatmap",
    dark: HEATMAP_PALETTE,
    lite: HEATMAP_PALETTE,
  },
  {
    key: "forest",
    label: "Forest",
    dark: FOREST_PALETTE,
    lite: FOREST_PALETTE,
  },
  {
    key: "garden",
    label: "Garden",
    dark: GARDEN_PALETTE,
    lite: GARDEN_PALETTE,
  },
  {
    key: "skyline",
    label: "Skyline",
    dark: SKYLINE_PALETTE,
    lite: SKYLINE_PALETTE,
  },
];
