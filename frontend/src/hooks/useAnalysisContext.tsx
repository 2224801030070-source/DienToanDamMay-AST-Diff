import React, { createContext, useContext, useEffect, useState } from "react";
import { fetchHealth } from "@/services/api";
import type { CompareResponse, HealthInfo } from "@/types";

interface AnalysisContextValue {
  activeAnalysis: CompareResponse | null;
  setActiveAnalysis: (res: CompareResponse | null) => void;
  health: HealthInfo | null;
  refreshHealth: () => Promise<void>;
}

const AnalysisContext = createContext<AnalysisContextValue | undefined>(undefined);

export function AnalysisProvider({ children }: { children: React.ReactNode }) {
  const [activeAnalysis, setActiveAnalysis] = useState<CompareResponse | null>(null);
  const [health, setHealth] = useState<HealthInfo | null>(null);

  const refreshHealth = async () => {
    try {
      const h = await fetchHealth();
      setHealth(h);
    } catch {
      setHealth(null);
    }
  };

  useEffect(() => {
    void refreshHealth();
  }, []);

  return (
    <AnalysisContext.Provider
      value={{ activeAnalysis, setActiveAnalysis, health, refreshHealth }}
    >
      {children}
    </AnalysisContext.Provider>
  );
}

export function useAnalysisContext() {
  const ctx = useContext(AnalysisContext);
  if (!ctx) {
    throw new Error("useAnalysisContext must be used inside AnalysisProvider");
  }
  return ctx;
}

