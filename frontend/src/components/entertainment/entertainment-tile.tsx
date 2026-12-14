import { Sparkles } from "lucide-react";
import { Tile } from "@/components/shared/tile";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { DiceCard } from "./dice-card";
import { TarotCard } from "./tarot-card";

export function EntertainmentTile() {
  return (
    <Tile
      area="entertainment"
      title="Развлечения"
      icon={Sparkles}
      contentClassName="flex min-w-0 flex-col gap-4"
    >
      <Tabs defaultValue="tarot" className="min-w-0 gap-4">
        <TabsList aria-label="Развлечения" className="min-h-11 w-full">
          <TabsTrigger value="tarot">Карта Таро</TabsTrigger>
          <TabsTrigger value="dice">Кубик</TabsTrigger>
        </TabsList>
        <TabsContent
          value="tarot"
          forceMount
          className="min-w-0 data-[state=inactive]:hidden"
        >
          <TarotCard />
        </TabsContent>
        <TabsContent
          value="dice"
          forceMount
          className="min-w-0 data-[state=inactive]:hidden"
        >
          <DiceCard />
        </TabsContent>
      </Tabs>
    </Tile>
  );
}
