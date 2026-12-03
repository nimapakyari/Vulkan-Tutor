import { useRef } from "react";
import * as Menu from "@radix-ui/react-dropdown-menu";
import { BookOpen, ClipboardList, Plus } from "lucide-react";

export function LessonActions({ onAdd, onQuiz, disabled, canAdd }: {
  onAdd: () => void; onQuiz: () => void; disabled: boolean; canAdd: boolean;
}) {
  const trigger = useRef<HTMLButtonElement>(null);
  const selection = useRef<(() => void) | null>(null);
  return <Menu.Root>
    <Menu.Trigger ref={trigger} className="icon-button study-add-lesson glass-surface" data-control="glass" data-glass aria-label="Create" title="Create" disabled={disabled}>
      <Plus size={20} aria-hidden="true" />
    </Menu.Trigger>
    <Menu.Portal><Menu.Content className="lesson-create-menu glass-surface" align="end" sideOffset={8} collisionPadding={8}
      onCloseAutoFocus={event => {
        if (!selection.current) return;
        event.preventDefault();
        trigger.current?.focus({ preventScroll: true });
        selection.current();
        selection.current = null;
      }}>
      <Menu.Item onSelect={() => { selection.current = onQuiz; }}><ClipboardList size={17} />Create quiz</Menu.Item>
      <Menu.Item disabled={!canAdd} onSelect={() => { selection.current = onAdd; }}><BookOpen size={17} />Add lessons</Menu.Item>
    </Menu.Content></Menu.Portal>
  </Menu.Root>;
}
