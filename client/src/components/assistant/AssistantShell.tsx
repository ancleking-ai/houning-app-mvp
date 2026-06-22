import { useAssistant } from "../../context/AssistantContext";
import AssistantDrawer from "./AssistantDrawer";
import AssistantFab from "./AssistantFab";

export default function AssistantShell() {
  const { drawerOpen, openAssistant, closeAssistant } = useAssistant();

  return (
    <>
      {!drawerOpen && <AssistantFab onClick={() => openAssistant()} />}
      <AssistantDrawer open={drawerOpen} onClose={closeAssistant} />
    </>
  );
}
