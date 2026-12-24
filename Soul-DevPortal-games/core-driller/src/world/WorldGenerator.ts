import { TILE_META, TileId } from './TileTypes';

export const WORLD_COLS = 32;
export const WORLD_ROWS = 450;
export const TILE_SIZE = 48;
export const SURFACE_ROWS = 3; // Rows 0, 1, 2 are sky; Row 3 is 0m surface ground
export const METERS_PER_ROW = 1.5;
export const MAX_DEPTH_METERS = Math.round((WORLD_ROWS - 2 - SURFACE_ROWS) * METERS_PER_ROW);
/** Depth (m) of each of the 8 relics, by relic id. */
export const RELIC_DEPTHS = [60, 115, 175, 240, 310, 385, 470, 565];
/** Biome bands for the HUD depth gauge (start depth in meters). */
export const BIOME_BANDS = [
  { name: 'Topsoil & Clay', from: 0, color: '#78543a' },
  { name: 'Obsidian Shale', from: 120, color: '#52525b' },
  { name: 'Crystal Rift', from: 260, color: '#6366f1' },
  { name: 'Magma Core', from: 420, color: '#dc2626' },
];

/** Rows per cached render chunk (see WorldRenderer). */
export const CHUNK_ROWS = 8;
export const CHUNK_COUNT = Math.ceil(WORLD_ROWS / CHUNK_ROWS);

export interface BiomeInfo {
  name: string;
  bgTop: string;
  bgBottom: string;
  ambientHeat: number;
}

export function rowToMeters(row: number): number {
  return Math.max(0, Math.round((row - SURFACE_ROWS) * METERS_PER_ROW));
}

export function getBiomeAtRow(row: number): BiomeInfo {
  const m = rowToMeters(row);
  if (m < 120) {
    return { name: 'Topsoil & Clay', bgTop: '#14110f', bgBottom: '#1c1510', ambientHeat: 0 };
  }
  if (m < 260) {
    return { name: 'Obsidian Shale', bgTop: '#121216', bgBottom: '#18181f', ambientHeat: 0 };
  }
  if (m < 420) {
    return { name: 'Crystal Rift', bgTop: '#0e0d24', bgBottom: '#17153b', ambientHeat: 0 };
  }
  return { name: 'Magma Core', bgTop: '#1f0b0b', bgBottom: '#330c0c', ambientHeat: 2.2 };
}

export class WorldGenerator {
  public readonly tiles = new Uint8Array(WORLD_COLS * WORLD_ROWS);
  public readonly tileHp = new Uint8Array(WORLD_COLS * WORLD_ROWS);
  public readonly revealed = new Uint8Array(WORLD_COLS * WORLD_ROWS); // 0=hidden, 1=lit, 2=radar
  public readonly relicIds = new Int8Array(WORLD_COLS * WORLD_ROWS);
  /** Bumped whenever a chunk's tiles or visibility change, so cached chunk images can redraw. */
  public readonly chunkVersion = new Uint32Array(CHUNK_COUNT);

  /** Mark the chunk holding this row (and neighbours, since tile edges look at adjacent rows). */
  public markRowDirty(row: number): void {
    const c = Math.floor(row / CHUNK_ROWS);
    if (c >= 0 && c < CHUNK_COUNT) this.chunkVersion[c]++;
    const above = Math.floor((row - 1) / CHUNK_ROWS);
    const below = Math.floor((row + 1) / CHUNK_ROWS);
    if (above !== c && above >= 0) this.chunkVersion[above]++;
    if (below !== c && below < CHUNK_COUNT) this.chunkVersion[below]++;
  }

  /** Radar highlight expired: hide scanned-but-unexplored tiles again. */
  public clearRadar(): void {
    for (let i = 0; i < this.revealed.length; i++) {
      if (this.revealed[i] === 2) {
        this.revealed[i] = 0;
        this.markRowDirty(Math.floor(i / WORLD_COLS));
      }
    }
  }

  private seed = 1337;

  public generate(seed = Math.floor(Math.random() * 1_000_000)): void {
    this.seed = seed;
    this.tiles.fill(TileId.AIR);
    this.tileHp.fill(0);
    this.revealed.fill(0);
    this.relicIds.fill(-1);
    for (let i = 0; i < this.chunkVersion.length; i++) this.chunkVersion[i]++;

    for (let row = 0; row < WORLD_ROWS; row++) {
      const m = rowToMeters(row);

      for (let col = 0; col < WORLD_COLS; col++) {
        const idx = row * WORLD_COLS + col;

        // Sky rows
        if (row < SURFACE_ROWS) {
          this.tiles[idx] = TileId.AIR;
          this.revealed[idx] = 1;
          continue;
        }

        // Bottom bedrock
        if (row >= WORLD_ROWS - 2) {
          this.setTile(idx, TileId.BEDROCK);
          continue;
        }

        // Surface crust (row 3) is soft dirt so player can always start digging anywhere
        if (row === SURFACE_ROWS) {
          this.setTile(idx, TileId.DIRT);
          this.revealed[idx] = 1;
          continue;
        }

        const nCave = this.fbm(col * 0.16, row * 0.16, 2);
        const nVein = this.fbm(col * 0.24 + 50, row * 0.24 + 50, 2);
        const r = this.hash2D(col, row);

        // Caves (sparse pockets)
        if (row > SURFACE_ROWS + 4 && nCave > 0.77) {
          this.setTile(idx, TileId.AIR);
          continue;
        }

        let tile: TileId;
        if (m < 120) {
          // Biome 1: Topsoil & Clay
          tile = nVein > 0.56 ? TileId.CLAY : TileId.DIRT;
          if (m > 12 && r < 0.045) tile = TileId.BOULDER;
          else if (nVein > 0.68 && r < 0.45) tile = TileId.COAL;
          else if (m > 20 && nVein > 0.72 && r < 0.35) tile = TileId.COPPER;
          else if (m > 48 && nVein > 0.74 && r < 0.32) tile = TileId.IRON;
        } else if (m < 260) {
          // Biome 2: Obsidian Shale
          tile = TileId.SHALE;
          if (r < 0.055) tile = TileId.GRAVEL;
          else if (r < 0.08) tile = TileId.BOULDER;
          else if (nVein > 0.69 && r < 0.42) tile = TileId.SILVER;
          else if (m > 150 && nVein > 0.72 && r < 0.38) tile = TileId.COBALT;
          else if (m > 190 && nVein > 0.75 && r < 0.34) tile = TileId.AMBER;
        } else if (m < 420) {
          // Biome 3: Crystal Rift
          tile = TileId.CRYSTAL_ROCK;
          if (r < 0.045) tile = TileId.GAS_POCKET;
          else if (r < 0.075) tile = TileId.GRAVEL;
          else if (nVein > 0.69 && r < 0.42) tile = TileId.SAPPHIRE;
          else if (m > 310 && nVein > 0.73 && r < 0.36) tile = TileId.EMERALD;
        } else {
          // Biome 4: Magma Core
          tile = TileId.BASALT;
          if (r < 0.055) tile = TileId.LAVA_POCKET;
          else if (nVein > 0.68 && r < 0.42) tile = TileId.RUBY;
          else if (m > 470 && nVein > 0.72 && r < 0.36) tile = TileId.AETHERIUM;
          else if (m > 530 && nVein > 0.75 && r < 0.32) tile = TileId.CORE_SHARD;
        }

        this.setTile(idx, tile);
      }
    }

    this.placeRelics();
  }

  private placeRelics(): void {
    for (let i = 0; i < RELIC_DEPTHS.length; i++) {
      const targetRow = Math.min(
        WORLD_ROWS - 6,
        SURFACE_ROWS + Math.round(RELIC_DEPTHS[i] / METERS_PER_ROW)
      );
      const col = 3 + Math.floor(this.hash2D(i * 17, targetRow * 31) * (WORLD_COLS - 6));
      const idx = targetRow * WORLD_COLS + col;
      this.setTile(idx, TileId.RELIC);
      this.relicIds[idx] = i;
    }
  }

  public setTile(idx: number, tile: TileId): void {
    this.tiles[idx] = tile;
    this.markRowDirty(Math.floor(idx / WORLD_COLS));
    this.tileHp[idx] = TILE_META[tile].hardness;
    if (tile !== TileId.RELIC) {
      this.relicIds[idx] = -1;
    }
  }

  public getTile(col: number, row: number): TileId {
    if (col < 0 || col >= WORLD_COLS || row < 0 || row >= WORLD_ROWS) {
      return TileId.BEDROCK;
    }
    return this.tiles[row * WORLD_COLS + col] as TileId;
  }

  public revealAround(centerCol: number, centerRow: number, radius: number, mode: 1 | 2 = 1): void {
    const rCeil = Math.ceil(radius);
    const rSq = radius * radius;
    const minC = Math.max(0, centerCol - rCeil);
    const maxC = Math.min(WORLD_COLS - 1, centerCol + rCeil);
    const minR = Math.max(0, centerRow - rCeil);
    const maxR = Math.min(WORLD_ROWS - 1, centerRow + rCeil);

    for (let r = minR; r <= maxR; r++) {
      for (let c = minC; c <= maxC; c++) {
        const dc = c - centerCol;
        const dr = r - centerRow;
        if (dc * dc + dr * dr <= rSq) {
          const idx = r * WORLD_COLS + c;
          const cur = this.revealed[idx];
          // mode 1 = explored (permanent); mode 2 = radar (only on unexplored tiles, temporary).
          const next = mode === 1 ? 1 : cur === 0 ? 2 : cur;
          if (next !== cur) {
            this.revealed[idx] = next;
            this.markRowDirty(r);
          }
        }
      }
    }
  }

  /**
   * Drops unstable gravel stacked above a freshly dug tile. Gravel never falls into the
   * rig's own cell (blockCol/blockRow): it stops on top of it and reports a crush instead.
   */
  public settleUnstableGravel(
    dugCol: number,
    dugRow: number,
    blockCol = -1,
    blockRow = -1
  ): { fallenRows: number; crushed: boolean } {
    let fallenRows = 0;
    let crushed = false;
    let checkRow = dugRow - 1;
    while (checkRow > SURFACE_ROWS) {
      const idx = checkRow * WORLD_COLS + dugCol;
      if (this.tiles[idx] === TileId.GRAVEL) {
        let dropRow = checkRow;
        while (dropRow + 1 < WORLD_ROWS && this.tiles[(dropRow + 1) * WORLD_COLS + dugCol] === TileId.AIR) {
          if (dugCol === blockCol && dropRow + 1 === blockRow) {
            crushed = true;
            break;
          }
          dropRow++;
        }
        if (dropRow > checkRow) {
          const targetIdx = dropRow * WORLD_COLS + dugCol;
          this.tiles[targetIdx] = TileId.GRAVEL;
          this.tileHp[targetIdx] = this.tileHp[idx];
          this.tiles[idx] = TileId.AIR;
          this.tileHp[idx] = 0;
          this.markRowDirty(checkRow);
          this.markRowDirty(dropRow);
          fallenRows = dropRow;
        }
        checkRow--;
      } else {
        break;
      }
    }
    return { fallenRows, crushed };
  }

  private hash2D(x: number, y: number): number {
    let n = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(this.seed, 1442695041);
    n = (n ^ (n >>> 13)) * 1274126177;
    return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
  }

  private valueNoise(x: number, y: number): number {
    const ix = Math.floor(x);
    const iy = Math.floor(y);
    const fx = x - ix;
    const fy = y - iy;
    const ux = fx * fx * (3 - 2 * fx);
    const uy = fy * fy * (3 - 2 * fy);

    const a = this.hash2D(ix, iy);
    const b = this.hash2D(ix + 1, iy);
    const c = this.hash2D(ix, iy + 1);
    const d = this.hash2D(ix + 1, iy + 1);

    return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
  }

  private fbm(x: number, y: number, octaves: number): number {
    let total = 0;
    let amp = 0.5;
    let freq = 1;
    let norm = 0;
    for (let i = 0; i < octaves; i++) {
      total += this.valueNoise(x * freq, y * freq) * amp;
      norm += amp;
      amp *= 0.5;
      freq *= 2;
    }
    return total / norm;
  }
}
