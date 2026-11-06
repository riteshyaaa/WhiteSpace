"use client";

import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";

export type Tool = "select" | "rect" | "circle" | "diamond" | "line" | "arrow" | "freehand" | "text";

type ToolContextType = {
  selectedTool: Tool;                         // UI
  setSelectedTool: React.Dispatch<React.SetStateAction<Tool>>;
  selectedToolRef: React.MutableRefObject<Tool>; // Canvas logic
  selectedColor: string;
  setSelectedColor: React.Dispatch<React.SetStateAction<string>>;
  selectedColorRef: React.MutableRefObject<string>;
};

const ToolContext = createContext<ToolContextType | null>(null);

export function ToolProvider({ children }: { children: React.ReactNode }) {
  const [selectedTool, setSelectedTool] = useState<Tool>("select");
  const [selectedColor, setSelectedColor] = useState("#ffffff");

  const selectedToolRef = useRef<Tool>(selectedTool);
  const selectedColorRef = useRef(selectedColor);

  // keep ref in sync with state
  useEffect(() => {
    selectedToolRef.current = selectedTool;
  }, [selectedTool]);

  useEffect(() => { selectedColorRef.current = selectedColor; }, [selectedColor]);

  return (
    <ToolContext.Provider
      value={{ selectedTool, setSelectedTool, selectedToolRef, selectedColor, setSelectedColor, selectedColorRef }}
    >
      {children}
    </ToolContext.Provider>
  );
}

export function useTool() {
  const context = useContext(ToolContext);
  if (!context) {
    throw new Error("useTool must be used inside ToolProvider");
  }
  return context;
}
