import { useAssistant } from "../../context/AssistantContext";
import AssistantDrawer from "./AssistantDrawer";
import AssistantFab from "./AssistantFab";

export default function AssistantShell() {
  const { drawerOpen, openAssistant, closeAssistant, isElderMode } = useAssistant();

  return (
    <>
      {!drawerOpen && !isElderMode && <AssistantFab onClick={() => openAssistant()} />}
      <AssistantDrawer open={drawerOpen} onClose={closeAssistant} />
    </>
  );
}
