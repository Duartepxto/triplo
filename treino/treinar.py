"""Trains the two small networks that find the point of a new dart.

python treino/treinar.py <data folder> <minutes>

The first looks at the whole board and says roughly where. The second looks at a small square
around that place and says exactly where. Progress goes to treino/dados/corrida, for the #treino page.
"""
import base64, io, json, math, sys, time
from pathlib import Path

import numpy as np
import torch
import torch.nn as nn
import torch.nn.functional as F
from PIL import Image

SIZE, MM, CROP = 384, 1.2, 64
HALF = SIZE * MM / 2
ORDER = [20, 1, 18, 4, 13, 6, 10, 15, 2, 17, 3, 19, 7, 16, 8, 11, 14, 9, 12, 5]


def block(a, b, stride=1):
    return nn.Sequential(nn.Conv2d(a, b, 3, stride, 1, bias=False), nn.BatchNorm2d(b), nn.ReLU(inplace=True))


class Net(nn.Module):
    """Goes down to see far, then back up to say where. `down` and `up` are lists of widths."""

    def __init__(self, down, up):
        super().__init__()
        self.first = block(6, down[0][0], down[0][1])
        self.down = nn.ModuleList(block(down[i][0], down[i + 1][0], down[i + 1][1]) for i in range(len(down) - 1))
        self.keep = [i for i in range(len(down) - 1) if down[i + 1][1] == 2]
        width = down[-1][0]
        ups = []
        for skip, w in zip(reversed(self.keep), up):
            ups.append(block(width + down[skip][0], w))
            width = w
        self.up = nn.ModuleList(ups)
        self.last = nn.Conv2d(width, 1, 1)

    def forward(self, x):
        x = self.first(x)
        seen = [x]
        for d in self.down:
            x = d(x)
            seen.append(x)
        for u, skip in zip(self.up, reversed(self.keep)):
            x = u(torch.cat([F.interpolate(x, scale_factor=2, mode='nearest'), seen[skip]], 1))
        return self.last(x)[:, 0]


# (width, stride) of each step
WHERE = ([(16, 2), (32, 2), (32, 1), (48, 2), (64, 2), (64, 1)], [48, 32, 24])
EXACT = ([(24, 1), (32, 2), (48, 1), (64, 2), (64, 1)], [48, 32])


def score(x, y):
    """The bed at a point, as in src/game/board.ts."""
    r = math.hypot(x, y)
    if r <= 6.35: return (25, 2)
    if r <= 15.9: return (25, 1)
    if r > 170: return (0, 0)
    n = ORDER[int((math.degrees(math.atan2(x, -y)) + 369) // 18) % 20]
    return (n, 2 if r >= 162 else 3 if 99 <= r <= 107 else 1)


def label(bed):
    n, m = bed
    return 'Fora' if n == 0 else ('Bull' if m == 2 else '25') if n == 25 else {1: '', 2: 'D', 3: 'T'}[m] + str(n)


class Data:
    def __init__(self, folder, name):
        self.tips = np.fromfile(f'{folder}/{name}.tips', 'f4').reshape(-1, 3, 2)
        self.pictures = np.memmap(f'{folder}/{name}.bin', 'u1', 'r').reshape(-1, 4, SIZE, SIZE, 3)

    def pair(self, i):
        g, k = divmod(i, 3)
        return self.pictures[g, k + 1], self.pictures[g, k], self.tips[g, k]

    def __len__(self):
        return len(self.tips) * 3


def prepare(after, before):
    """What a network sees: the picture now, and what changed."""
    return torch.cat([after - 0.45, (after - before) * 2], 1)


def batch(data, picks, rng):
    after, before, tips, there = [], [], [], []
    for i in picks:
        a, b, t = data.pair(int(i))
        # Sometimes nobody threw. The model must learn to say nothing.
        real = rng.random() > 0.12
        a, b, t = np.array(a), np.array(b), np.array(t)
        if not real:
            # Same board, other grain, and straightened a hair differently.
            a = np.clip(b + rng.normal(0, 3, b.shape), 0, 255)
            u, v = rng.uniform(0, 0.4, 2)
            a = (a * (1 - u) + np.roll(a, 1, 0) * u) * (1 - v) + np.roll(a, 1, 1) * v
            a = a.astype('u1')
        if rng.random() < 0.5: a, b, t = a[:, ::-1].copy(), b[:, ::-1].copy(), t * [-1, 1]
        after.append(a); before.append(b); tips.append(t); there.append(real)
    n = len(picks)
    after = torch.from_numpy(np.stack(after)).permute(0, 3, 1, 2).float() / 255
    before = torch.from_numpy(np.stack(before)).permute(0, 3, 1, 2).float() / 255
    # Other lights, other cameras, and a small difference between the two pictures.
    tone = torch.rand(n, 3, 1, 1) * 0.5 + 0.7
    bend = torch.rand(n, 1, 1, 1) * 0.6 + 0.75
    slip = 1 + torch.randn(n, 3, 1, 1) * 0.02
    after = (after.clamp_min(0) ** bend * tone * slip + torch.randn_like(after) * 0.008).clamp(0, 1)
    before = (before.clamp_min(0) ** bend * tone + torch.randn_like(before) * 0.008).clamp(0, 1)
    return after, before, torch.tensor(np.stack(tips), dtype=torch.float32), torch.tensor(there)


def crop(x, corner):
    return torch.stack([x[i, :, int(v):int(v) + CROP, int(u):int(u) + CROP] for i, (u, v) in enumerate(corner)])


def corners(px):
    return (px - CROP / 2).round().clamp(0, SIZE - CROP)


def grid(n):
    return torch.arange(n) + 0.5


def loss_where(heat, tips, there):
    n = heat.shape[-1]
    c = (tips + HALF) / (2 * HALF) * n
    d = (grid(n)[None, None] - c[:, :1, None]) ** 2 + (grid(n)[None, :, None] - c[:, 1:, None]) ** 2
    goal = torch.exp(-d / (2 * 1.2 ** 2)) * there[:, None, None]
    p = heat.sigmoid().clamp(1e-5, 1 - 1e-5)
    peak = (goal > 0.8).float()
    return -(peak * (1 - p) ** 2 * p.log() + (1 - peak) * (1 - goal) ** 4 * p ** 2 * (1 - p).log()).sum() / max(1, int(there.sum()))


def loss_exact(heat, spot, there):
    """`spot` is where the point is inside the square, in its pixels."""
    n = heat.shape[-1]
    d = (grid(n)[None, None] - spot[:, :1, None]) ** 2 + (grid(n)[None, :, None] - spot[:, 1:, None]) ** 2
    goal = torch.exp(-d / (2 * 0.8 ** 2)).flatten(1)
    goal = goal / goal.sum(1, keepdim=True).clamp_min(1e-6)
    return (-(goal * heat.flatten(1).log_softmax(1)).sum(1) * there).sum() / max(1, int(there.sum()))


def peak(p):
    """Centre of the hottest place, finer than one cell."""
    n = p.shape[-1]
    top = p.flatten(1).argmax(1)
    v, u = top // n, top % n
    near = ((grid(n)[None, None] - 0.5 - u[:, None, None]).abs() <= 2) & ((grid(n)[None, :, None] - 0.5 - v[:, None, None]).abs() <= 2)
    q = p * near
    q = q / q.sum((1, 2), keepdim=True)
    return torch.stack([(q * grid(n)[None, None]).sum((1, 2)), (q * grid(n)[None, :, None]).sum((1, 2))], 1)


@torch.no_grad()
def find(where, exact, after, before):
    x = prepare(after, before)
    heat = where(F.avg_pool2d(x, 2)).sigmoid()
    corner = corners(peak(heat) * SIZE / heat.shape[-1])
    fine = exact(crop(x, corner)).flatten(1).softmax(1).view(-1, CROP, CROP)
    return (peak(fine) + corner) * MM - HALF, heat.amax((1, 2)), heat


def export(net, sizes):
    """Convolutions with the normalisation folded in, ready for the small runner in the browser."""
    parts, weights = [], []
    layers = [net.first, *net.down, *net.up]
    for l in [*layers, net.last]:
        conv = l[0] if isinstance(l, nn.Sequential) else l
        w, b = conv.weight.detach(), conv.bias.detach() if conv.bias is not None else torch.zeros(conv.out_channels)
        if isinstance(l, nn.Sequential):
            bn = l[1]
            k = bn.weight.detach() / (bn.running_var + bn.eps).sqrt()
            w, b = w * k[:, None, None, None], bn.bias.detach() - bn.running_mean * k
        parts.append({'in': conv.in_channels, 'out': conv.out_channels, 'size': conv.kernel_size[0], 'stride': conv.stride[0]})
        weights += [w.numpy().ravel(), b.numpy().ravel()]
    return {'layers': parts, 'downs': len(net.down), 'keep': net.keep, 'input': sizes}, np.concatenate(weights)


def save(folder, where, exact):
    a, wa = export(where, SIZE // 2)
    b, wb = export(exact, CROP)
    # Half precision: half the download, and no difference to the answers.
    np.concatenate([wa, wb]).astype('<f2').tofile(folder / 'modelo.bin')
    (folder / 'modelo.json').write_text(json.dumps({'size': SIZE, 'mm': MM, 'crop': CROP, 'where': a, 'exact': b}))
    torch.save({'where': where.state_dict(), 'exact': exact.state_dict()}, folder / 'modelo.pt')


def write(path, data):
    # The page may read at any moment, so the file changes in one go.
    new = path.with_suffix('.new')
    new.write_text(json.dumps(data))
    for _ in range(20):
        try:
            new.replace(path)
            return
        except PermissionError:
            time.sleep(0.05)


def main():
    folder, minutes = sys.argv[1], float(sys.argv[2])
    out = Path(__file__).parent / 'dados' / 'corrida'
    out.mkdir(parents=True, exist_ok=True)
    torch.manual_seed(1)
    rng = np.random.default_rng(1)
    data, test = Data(folder, 'treino'), Data(folder, 'prova')
    where, exact = Net(*WHERE), Net(*EXACT)
    # Starts by believing there is no dart anywhere.
    nn.init.constant_(where.last.bias, -4)
    params = [*where.parameters(), *exact.parameters()]
    opt = torch.optim.AdamW(params, lr=2e-3, weight_decay=1e-4)

    ta = [test.pair(i) for i in range(len(test))]
    test_after = torch.from_numpy(np.stack([t[0] for t in ta])).permute(0, 3, 1, 2).float() / 255
    test_before = torch.from_numpy(np.stack([t[1] for t in ta])).permute(0, 3, 1, 2).float() / 255
    test_tips = torch.from_numpy(np.stack([t[2] for t in ta]))
    shown = [i * (len(test) // 8) + i % 3 for i in range(8)]
    for k, i in enumerate(shown): Image.fromarray(np.array(ta[i][0])).save(out / f'lance{k}.jpg', quality=88)

    status = {'state': 'a treinar', 'minutes': minutes, 'throws': len(data), 'tests': len(test), 'weights': sum(p.numel() for p in params), 'size': SIZE, 'mm': MM,
              'truth': [{'x': float(test_tips[i][0]), 'y': float(test_tips[i][1]), 'label': label(score(*map(float, test_tips[i])))} for i in shown], 'checks': []}
    start, step, seen, sums = time.time(), 0, 0, []
    every = max(20.0, minutes * 60 / 45)
    due = 0.0
    order, at = rng.permutation(len(data)), 0
    while True:
        spent = time.time() - start
        over = spent >= minutes * 60
        if spent >= due or over:
            where.eval(); exact.eval()
            found, sure, heats = [], [], []
            for i in range(0, len(test), 30):
                p, s, h = find(where, exact, test_after[i:i + 30], test_before[i:i + 30])
                found.append(p); sure.append(s); heats.append(h)
            found, sure, heats = torch.cat(found), torch.cat(sure), torch.cat(heats)
            nothing = find(where, exact, test_before[:40], test_before[:40].roll(0) * 0.99)[1]
            off = (found - test_tips).norm(dim=1)
            right = [score(*map(float, a)) == score(*map(float, b)) and float(s) >= 0.4 for a, b, s in zip(found, test_tips, sure)]
            glow = np.concatenate([(heats[i].numpy() * 255).astype('u1') for i in shown], 1)
            png = io.BytesIO(); Image.fromarray(glow).save(png, 'PNG')
            status['checks'].append({'minute': spent / 60, 'step': step, 'seen': seen, 'loss': float(np.mean(sums)) if sums else None,
                                     'right': sum(right) / len(right), 'median': float(off.median()), 'p90': float(off.quantile(0.9)), 'invented': int((nothing > 0.4).sum()),
                                     'glow': base64.b64encode(png.getvalue()).decode(),
                                     'found': [{'x': float(found[i][0]), 'y': float(found[i][1]), 'label': label(score(*map(float, found[i]))), 'sure': float(sure[i])} for i in shown]})
            if over: status['state'] = 'acabou'
            save(out, where, exact)
            write(out / 'estado.json', status)
            c = status['checks'][-1]
            print(f"{c['minute']:.1f} min  passo {step}  perda {c['loss'] or 0:.2f}  certos {c['right']:.1%}  metade até {c['median']:.1f} mm  90% até {c['p90']:.1f} mm", flush=True)
            if over: return
            sums = []
            due = time.time() - start + every
            where.train(); exact.train()
        # Warm up, then slow down to nothing at the end.
        progress = min(1, (time.time() - start) / (minutes * 60))
        rate = 2.5e-3 * min(1, step / 100 + 0.05) * (0.5 + 0.5 * math.cos(math.pi * progress)) + 1e-5
        for group in opt.param_groups: group['lr'] = rate
        if at + 16 > len(order): order, at = rng.permutation(len(data)), 0
        after, before, tips, there = batch(data, order[at:at + 16], rng)
        at += 16
        x = prepare(after, before)
        # The first network can be off by a couple of centimetres, so the second trains with that.
        px = (tips + HALF) / MM
        corner = corners(px + torch.randn_like(px) * 7)
        a = loss_where(where(F.avg_pool2d(x, 2)), tips, there)
        b = loss_exact(exact(crop(x, corner)), px - corner, there)
        loss = a + b
        opt.zero_grad(); loss.backward()
        nn.utils.clip_grad_norm_(params, 5)
        opt.step()
        sums.append(loss.item()); step += 1; seen += 16


if __name__ == '__main__':
    main()
