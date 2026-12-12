import { Sparkles } from "lucide-react";
import { Tile } from "@/components/shared/tile";
import { TarotCard } from "./tarot-card";

export function EntertainmentTile() {
  return (
    <Tile
      area="entertainment"
      title="Развлечения"
      icon={Sparkles}
      contentClassName="flex min-w-0 flex-col gap-4"
    >
      <TarotCard />
    </Tile>
  );
}
