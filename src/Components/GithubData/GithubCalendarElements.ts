import styled from "styled-components";

const MONO_FONT_FAMILY = "'Courier New', monospace";

export const CalendarContainer = styled.div`
  padding: 1.5rem 0;
  width: 100%;
  font-family: ${MONO_FONT_FAMILY};
`;

export const ThemePills = styled.div`
  display: flex;
  gap: 0.6rem;
  margin-bottom: 1.4rem;
  flex-wrap: wrap;
`;

export const ThemePillButton = styled.button<{ $isActive: boolean; $accentColor: string }>`
  cursor: pointer;
  border-radius: 20px;
  padding: 4px 14px;
  font-size: 11px;
  font-family: ${MONO_FONT_FAMILY};
  letter-spacing: 0.05em;
  transition: all 0.25s;
  outline: none;
  border: 0.5px solid
    ${({ $isActive, $accentColor, theme }) =>
      $isActive ? $accentColor : `var(${theme.color["github-calendar-cell-outline"]})`};
  background: ${({ $isActive, $accentColor }) => ($isActive ? `${$accentColor}22` : "transparent")};
  color: ${({ $isActive, $accentColor, theme }) => ($isActive ? $accentColor : `var(${theme.color.font})`)};
`;

export const ChartArea = styled.div`
  position: relative;
`;

export const Legend = styled.div`
  position: absolute;
  top: -15.5px;
  right: 0;
  display: flex;
  align-items: center;
  gap: 4px;
  font-size: 9px;
  font-family: ${MONO_FONT_FAMILY};
  color: ${({ theme }) => `var(${theme.color.font})`};
  opacity: 0.8;
  z-index: 1;
`;

export const LegendColor = styled.div<{ $color: string }>`
  width: 11px;
  height: 11px;
  border-radius: 2px;
  flex-shrink: 0;
  background: ${({ $color }) => $color};
  border: 0.5px solid ${({ theme }) => `var(${theme.color["github-calendar-cell-outline"]})`};
`;

export const ScrollArea = styled.div`
  overflow-x: auto;
  overflow-y: hidden;
  border: 0.5px solid ${({ theme }) => `var(${theme.color["github-calendar-cell-outline"]})`};
  border-radius: 8px;
  padding-top: 16px;
  margin-top: 20px;
  scrollbar-width: thin;

  &::-webkit-scrollbar {
    height: 4px;
  }

  &::-webkit-scrollbar-track {
    background: transparent;
  }

  &::-webkit-scrollbar-thumb {
    border-radius: 2px;
    background: ${({ theme }) => `var(${theme.color["github-calendar-cell-outline"]})`};
  }
`;

export const Controls = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-top: 10px;
  gap: 1rem;
`;

export const YearButtons = styled.div`
  display: flex;
  gap: 6px;
  flex-wrap: wrap;
`;

export const YearButton = styled.button<{ $isActive: boolean; $accentColor: string }>`
  cursor: pointer;
  border-radius: 4px;
  padding: 3px 10px;
  font-size: 11px;
  font-family: ${MONO_FONT_FAMILY};
  transition: all 0.25s;
  outline: none;
  background: ${({ $isActive, $accentColor }) => ($isActive ? `${$accentColor}18` : "transparent")};
  border: 0.5px solid
    ${({ $isActive, $accentColor, theme }) =>
      $isActive ? $accentColor : `var(${theme.color["github-calendar-cell-outline"]})`};
  color: ${({ $isActive, $accentColor, theme }) => ($isActive ? $accentColor : `var(${theme.color.font})`)};
`;

export const PlayButton = styled.button<{ $isPlaying: boolean; $accentColor: string }>`
  cursor: pointer;
  border-radius: 50%;
  width: 34px;
  height: 34px;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 12px;
  background: transparent;
  transition: all 0.25s;
  outline: none;
  flex-shrink: 0;
  border: 0.5px solid
    ${({ $isPlaying, $accentColor, theme }) =>
      $isPlaying ? $accentColor : `var(${theme.color["github-calendar-cell-outline"]})`};
  color: ${({ $isPlaying, $accentColor, theme }) => ($isPlaying ? $accentColor : `var(${theme.color.font})`)};
`;

export const EmptyState = styled.p`
  font-size: 1rem;
  opacity: 0.85;
`;
