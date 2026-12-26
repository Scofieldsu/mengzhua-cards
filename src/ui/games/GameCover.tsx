import type { ComponentChildren } from 'preact';
import type { GameId } from '../../config/park';
import { ItemGlyph } from '../../pets/outfits';
import { PetView } from '../../pets/PetView';
import { FoeArt, HazardArt, MouseArt } from './art';

/** 封面上摆的东西：位置和大小按封面的百分比 */
function At({ x, y, w, turn = 0, children }: { x: number; y: number; w: number; turn?: number; children: ComponentChildren }) {
  return <span style={{ left: `${x}%`, top: `${y}%`, width: `${w}%`, transform: `rotate(${turn}deg)` }}>{children}</span>;
}

const Card = ({ children }: { children: ComponentChildren }) => <span class="card">{children}</span>;

const COVERS: Record<GameId, () => ComponentChildren> = {
  merge: () => (
    <>
      <At x={3} y={46} w={26}><PetView breed="hamster" /></At>
      <At x={27} y={28} w={34}><PetView breed="rabbit" /></At>
      <At x={54} y={0} w={46}><PetView breed="panda" /></At>
    </>
  ),
  match3: () => (
    <>
      <At x={2} y={22} w={36}><PetView breed="orange" /></At>
      <At x={32} y={10} w={36}><PetView breed="orange" /></At>
      <At x={62} y={22} w={36}><PetView breed="orange" /></At>
    </>
  ),
  catch: () => (
    <>
      <At x={8} y={2} w={24} turn={-14}><ItemGlyph itemId="fish" /></At>
      <At x={70} y={0} w={22} turn={12}><ItemGlyph itemId="can" /></At>
      <At x={76} y={44} w={18}><HazardArt kind="chili" /></At>
      <At x={28} y={22} w={44}><PetView breed="corgi" pose="play" /></At>
    </>
  ),
  memory: () => (
    <>
      <At x={6} y={12} w={36} turn={-10}><Card><PetView breed="ragdoll" /></Card></At>
      <At x={58} y={12} w={36} turn={10}><Card><PetView breed="ragdoll" /></Card></At>
    </>
  ),
  duel: () => (
    <>
      <At x={2} y={12} w={46}><PetView breed="husky" /></At>
      <At x={54} y={16} w={42}><FoeArt id="dust" boss /></At>
    </>
  ),
  defense: () => (
    <>
      <At x={0} y={4} w={42}><PetView breed="hedgehog" /></At>
      <At x={46} y={44} w={24} turn={-8}><ItemGlyph itemId="fish" /></At>
      <At x={68} y={24} w={32}><MouseArt kind="normal" /></At>
    </>
  ),
};

export function GameCover({ game }: { game: GameId }) {
  return <div class="mzg-cover" aria-hidden="true">{COVERS[game]()}</div>;
}
