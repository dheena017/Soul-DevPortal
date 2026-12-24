"""Makes a QR code (byte mode, error correction M, versions 1-10) as a grid of booleans."""

from __future__ import annotations

# version: (all codewords, error correction codewords per block, blocks, alignment centres)
VERSIONS = {
    1: (26, 10, 1, ()),
    2: (44, 16, 1, (6, 18)),
    3: (70, 26, 1, (6, 22)),
    4: (100, 18, 2, (6, 26)),
    5: (134, 24, 2, (6, 30)),
    6: (172, 16, 4, (6, 34)),
    7: (196, 18, 4, (6, 22, 38)),
    8: (242, 22, 4, (6, 24, 42)),
    9: (292, 22, 5, (6, 26, 46)),
    10: (346, 26, 5, (6, 28, 50)),
}

MASKS = (
    lambda r, c: (r + c) % 2 == 0,
    lambda r, c: r % 2 == 0,
    lambda r, c: c % 3 == 0,
    lambda r, c: (r + c) % 3 == 0,
    lambda r, c: (r // 2 + c // 3) % 2 == 0,
    lambda r, c: r * c % 2 + r * c % 3 == 0,
    lambda r, c: (r * c % 2 + r * c % 3) % 2 == 0,
    lambda r, c: ((r + c) % 2 + r * c % 3) % 2 == 0,
)

# Powers and logarithms in GF(256) with the QR polynomial.
EXP, LOG = [1] * 510, [0] * 256
for _i in range(1, 255):
    _v = EXP[_i - 1] << 1
    EXP[_i] = _v ^ 0x11D if _v > 255 else _v
for _i in range(255):
    LOG[EXP[_i]] = _i
    EXP[_i + 255] = EXP[_i]


def _times(a: int, b: int) -> int:
    return EXP[LOG[a] + LOG[b]] if a and b else 0


def _correction(data: bytes, count: int) -> bytes:
    generator = [1]
    for power in range(count):
        longer = generator + [0]
        for i, value in enumerate(generator):
            longer[i + 1] ^= _times(value, EXP[power])
        generator = longer
    rest = list(data) + [0] * count
    for i in range(len(data)):
        lead = rest[i]
        for j, value in enumerate(generator):
            rest[i + j] ^= _times(value, lead)
    return bytes(rest[len(data):])


def _codewords(data: bytes) -> tuple[int, bytes]:
    for version, (total, ecc, blocks, _) in VERSIONS.items():
        capacity = total - ecc * blocks
        count_bits = 8 if version < 10 else 16
        if 4 + count_bits + 8 * len(data) <= 8 * capacity:
            break
    else:
        raise ValueError("The text is too long for a QR code")
    bits = "0100" + format(len(data), f"0{count_bits}b") + "".join(format(b, "08b") for b in data)
    bits += "0" * min(4, 8 * capacity - len(bits))
    bits += "0" * (-len(bits) % 8)
    words = bytes(int(bits[i : i + 8], 2) for i in range(0, len(bits), 8))
    words += (b"\xec\x11" * capacity)[: capacity - len(words)]

    short, longer_blocks = divmod(capacity, blocks)
    pieces, start = [], 0
    for block in range(blocks):
        end = start + short + (block >= blocks - longer_blocks)
        pieces.append(words[start:end])
        start = end
    checks = [_correction(piece, ecc) for piece in pieces]
    mixed = [p[i] for i in range(short + 1) for p in pieces if i < len(p)]
    mixed += [c[i] for i in range(ecc) for c in checks]
    return version, bytes(mixed)


def _with_check(value: int, bits: int, polynomial: int) -> int:
    """Append a BCH remainder of `bits` bits."""
    rest = value << bits
    while rest.bit_length() > bits:
        rest ^= polynomial << (rest.bit_length() - bits - 1)
    return value << bits | rest


def _fixed_parts(version: int) -> tuple[list[list[bool]], list[list[bool]]]:
    size = 17 + 4 * version
    grid = [[False] * size for _ in range(size)]
    taken = [[False] * size for _ in range(size)]

    def put(r, c, dark):
        if 0 <= r < size and 0 <= c < size:
            grid[r][c], taken[r][c] = bool(dark), True

    for i in range(size):
        put(6, i, i % 2 == 0)
        put(i, 6, i % 2 == 0)
    for row, col in ((3, 3), (3, size - 4), (size - 4, 3)):
        for dr in range(-4, 5):
            for dc in range(-4, 5):
                put(row + dr, col + dc, max(abs(dr), abs(dc)) not in (2, 4))
    centres = VERSIONS[version][3]
    for row in centres:
        for col in centres:
            if (row, col) in ((6, 6), (6, centres[-1]), (centres[-1], 6)):
                continue
            for dr in range(-2, 3):
                for dc in range(-2, 3):
                    put(row + dr, col + dc, max(abs(dr), abs(dc)) != 1)
    if version >= 7:
        info = _with_check(version, 12, 0x1F25)
        for i in range(18):
            put(size - 11 + i % 3, i // 3, info >> i & 1)
            put(i // 3, size - 11 + i % 3, info >> i & 1)
    _put_format(put, size, 0)  # only reserves the place for now
    return grid, taken


def _put_format(put, size: int, mask: int) -> None:
    info = _with_check(mask, 10, 0x537) ^ 0x5412  # level M is 00
    for i in range(15):
        dark = info >> i & 1
        # Around the top-left square, stepping over the timing lines.
        if i < 8:
            put(i + (i > 5), 8, dark)
            put(8, size - 1 - i, dark)
        else:
            put(8, 7 if i == 8 else 14 - i, dark)
            put(size - 15 + i, 8, dark)
    put(size - 8, 8, True)


def _penalty(grid: list[list[bool]]) -> int:
    size = len(grid)
    score = 0
    lines = ["".join("1" if v else "0" for v in line) for line in (*grid, *zip(*grid))]
    for line in lines:
        run = 1
        for i in range(1, size + 1):
            if i < size and line[i] == line[i - 1]:
                run += 1
            else:
                score += run - 2 if run >= 5 else 0
                run = 1
        for i in range(size - 10):
            score += 40 * (line[i : i + 11] in ("10111010000", "00001011101"))
    for r in range(size - 1):
        for c in range(size - 1):
            score += 3 * (grid[r][c] == grid[r][c + 1] == grid[r + 1][c] == grid[r + 1][c + 1])
    dark = sum(map(sum, grid))
    return score + 10 * (abs(dark * 20 - size * size * 10) // (size * size))


def matrix(text: str) -> list[list[bool]]:
    """Dark modules are True. There is no quiet zone around the code."""
    version, words = _codewords(text.encode("utf-8"))
    base, taken = _fixed_parts(version)
    size = len(base)

    bits = [word >> shift & 1 for word in words for shift in range(7, -1, -1)]
    path, upward = [], True
    for right in range(size - 1, 0, -2):
        right -= right <= 6  # skip the vertical timing line
        for r in range(size - 1, -1, -1) if upward else range(size):
            path += [(r, c) for c in (right, right - 1) if not taken[r][c]]
        upward = not upward
    bits += [0] * (len(path) - len(bits))

    best, best_score = base, None
    for number, flips in enumerate(MASKS):
        grid = [row[:] for row in base]
        for (r, c), bit in zip(path, bits):
            grid[r][c] = bool(bit) != flips(r, c)

        def put(r, c, dark, grid=grid):
            grid[r][c] = bool(dark)

        _put_format(put, size, number)
        score = _penalty(grid)
        if best_score is None or score < best_score:
            best, best_score = grid, score
    return best
