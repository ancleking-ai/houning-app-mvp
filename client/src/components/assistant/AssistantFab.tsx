import { useAssistant } from "../../context/AssistantContext";
import { useUser } from "../../context/UserContext";

interface AssistantFabProps {
  onClick: () => void;
}

export default function AssistantFab({ onClick }: AssistantFabProps) {
  const { isElderMode, tabBarVisible } = useAssistant();
  const { loading: userLoading } = useUser();

  return (
    <button
      type="button"
      aria-label="打开小宁助手"
      disabled={userLoading}
      className={[
        "assistant-fab",
        isElderMode ? "assistant-fab-elder" : "",
        tabBarVisible ? "assistant-fab-with-tab" : "assistant-fab-no-tab",
      ].join(" ")}
      onClick={onClick}
    >
      <span className="assistant-fab-label">宁</span>
    </button>
  );
}
