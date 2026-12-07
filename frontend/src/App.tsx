import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { AnalysisProvider } from "@/hooks/useAnalysisContext";
import { DashboardLayout } from "@/layouts/DashboardLayout";
import { ASTExplorerPage } from "@/pages/ASTExplorerPage";
import { ComparePage } from "@/pages/ComparePage";
import { DashboardPage } from "@/pages/DashboardPage";
import { DatasetPage } from "@/pages/DatasetPage";
import { EvaluationPage } from "@/pages/EvaluationPage";
import { HistoryPage } from "@/pages/HistoryPage";
import { SettingsPage } from "@/pages/SettingsPage";

export function App() {
  return (
    <AnalysisProvider>
      <BrowserRouter>
        <Routes>
          <Route element={<DashboardLayout />}>
            <Route path="/" element={<DashboardPage />} />
            <Route path="/compare" element={<ComparePage />} />
            <Route path="/ast-explorer" element={<ASTExplorerPage />} />
            <Route path="/dataset" element={<DatasetPage />} />
            <Route path="/evaluation" element={<EvaluationPage />} />
            <Route path="/history" element={<HistoryPage />} />
            <Route path="/settings" element={<SettingsPage />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Route>
        </Routes>
      </BrowserRouter>
    </AnalysisProvider>
  );
}

export default App;

