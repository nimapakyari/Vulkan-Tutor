import { Ellipsis, RefreshCw } from "lucide-react";
import * as Menu from "@radix-ui/react-dropdown-menu";

export function PracticeMenu({ busy, onRegenerate }: {
  busy: boolean; onRegenerate: (request: string) => void;
}) {
  return <Menu.Root>
    <Menu.Trigger asChild><button className="icon-button" type="button" aria-label="Practice options"><Ellipsis size={19} /></button></Menu.Trigger>
    <Menu.Portal>
      <Menu.Content className="study-menu" align="end" sideOffset={6}>
        <Menu.Item disabled={busy} onSelect={() => onRegenerate("Create a harder transfer activity using a fresh situation. Use my recent attempts to focus on repeated mistakes.")}>
          <RefreshCw size={15} />{"Try another example"}
        </Menu.Item>
      </Menu.Content>
    </Menu.Portal>
  </Menu.Root>;
}
