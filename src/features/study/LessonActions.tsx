import { useRef } from "react";
import * as Menu from "@radix-ui/react-dropdown-menu";
import { Bookmark, BookOpen, ClipboardList, Ellipsis, Library, Plus, Volume2, VolumeX } from "lucide-react";

type MobileActions = {
  soundEnabled: boolean;
  onToggleSound: () => void;
  onCourses: () => void;
  onNewCourse?: () => void;
  onSaved?: () => void;
  savedDisabled: boolean;
};

export function LessonActions({ onAdd, onQuiz, disabled, canAdd, mobile }: {
  onAdd?: () => void; onQuiz?: () => void; disabled: boolean; canAdd: boolean; mobile?: MobileActions;
}) {
  const trigger = useRef<HTMLButtonElement>(null);
  const selection = useRef<(() => void) | null>(null);
  const label = mobile ? "More lesson actions" : "Create";
  const Icon = mobile ? Ellipsis : Plus;
  return <Menu.Root>
    <Menu.Trigger ref={trigger} className="icon-button glass-surface" data-control="glass" data-glass aria-label={label} title={label} disabled={!mobile && disabled && Boolean(onAdd || onQuiz)}>
      <Icon aria-hidden="true" />
    </Menu.Trigger>
    <Menu.Portal><Menu.Content className="lesson-create-menu glass-surface" align="end" sideOffset={8} collisionPadding={8}
      onCloseAutoFocus={event => {
        if (!selection.current) return;
        event.preventDefault();
        trigger.current?.focus({ preventScroll: true });
        selection.current();
        selection.current = null;
      }}>
      {mobile && <>
        <Menu.Item className="workspace-sound" onSelect={mobile.onToggleSound}>
          {mobile.soundEnabled ? <Volume2 size={17} aria-hidden="true" /> : <VolumeX size={17} aria-hidden="true" />}
          {mobile.soundEnabled ? "Mute sound" : "Unmute sound"}
        </Menu.Item>
        <Menu.Item onSelect={() => { selection.current = mobile.onCourses; }}><Library size={17} aria-hidden="true" />Browse courses</Menu.Item>
        <Menu.Item disabled={mobile.savedDisabled || !mobile.onSaved}
          onSelect={() => { selection.current = mobile.onSaved ?? null; }}><Bookmark size={17} aria-hidden="true" />Saved</Menu.Item>
        <Menu.Separator className="lesson-action-divider" />
        <Menu.Item disabled={!mobile.onNewCourse}
          onSelect={() => { selection.current = mobile.onNewCourse ?? null; }}><Plus size={17} aria-hidden="true" />New course</Menu.Item>
      </>}
      <Menu.Item disabled={disabled || !onQuiz} onSelect={() => { selection.current = onQuiz ?? null; }}><ClipboardList size={17} aria-hidden="true" />Create quiz</Menu.Item>
      <Menu.Item disabled={disabled || !canAdd || !onAdd} onSelect={() => { selection.current = onAdd ?? null; }}><BookOpen size={17} aria-hidden="true" />Add lessons</Menu.Item>
    </Menu.Content></Menu.Portal>
  </Menu.Root>;
}
