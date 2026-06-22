import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
  type ReactNode,
} from "react";

interface OpenPanelOptions {
  seedPrompt?: string;
}

interface AdminAgentPanelContextValue {
  isOpen: boolean;
  seedPrompt: string | null;
  seedKey: number;
  openPanel: (options?: OpenPanelOptions) => void;
  closePanel: () => void;
  togglePanel: () => void;
  clearSeedPrompt: () => void;
}

const AdminAgentPanelContext = createContext<AdminAgentPanelContextValue | null>(
  null
);

export function AdminAgentPanelProvider({ children }: { children: ReactNode }) {
  const [isOpen, setIsOpen] = useState(false);
  const [seedPrompt, setSeedPrompt] = useState<string | null>(null);
  const [seedKey, setSeedKey] = useState(0);

  const openPanel = useCallback((options?: OpenPanelOptions) => {
    if (options?.seedPrompt) {
      setSeedPrompt(options.seedPrompt);
      setSeedKey((key) => key + 1);
    }
    setIsOpen(true);
  }, []);

  const closePanel = useCallback(() => {
    setIsOpen(false);
  }, []);

  const togglePanel = useCallback(() => {
    setIsOpen((open) => !open);
  }, []);

  const clearSeedPrompt = useCallback(() => {
    setSeedPrompt(null);
  }, []);

  const value = useMemo(
    () => ({
      isOpen,
      seedPrompt,
      seedKey,
      openPanel,
      closePanel,
      togglePanel,
      clearSeedPrompt,
    }),
    [isOpen, seedPrompt, seedKey, openPanel, closePanel, togglePanel, clearSeedPrompt]
  );

  return (
    <AdminAgentPanelContext.Provider value={value}>
      {children}
    </AdminAgentPanelContext.Provider>
  );
}

export function useAdminAgentPanel() {
  const ctx = useContext(AdminAgentPanelContext);
  if (!ctx) {
    throw new Error("useAdminAgentPanel must be used within AdminAgentPanelProvider");
  }
  return ctx;
}
