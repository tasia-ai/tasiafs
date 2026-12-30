# TasiaFS • Blood prototype 0.2

[Run the example](https://tasia-ai.github.io/tasiafs/#demo) or open index.html in a modern browser. Choose files, download TasiaFS.tfs, then reopen it and download individual restored files. No server, npm or network request is needed to process files. The sample intentionally favors run-length encoding.

## Rebuild and test

From the repository root with [Blood 0.0.28](https://github.com/anomalyco/blood/releases/tag/v0.0.28), Clang and wasm-ld 19, Python 3 and a POSIX shell on Linux:

    sh build.sh
    python3 -m pip install playwright
    python3 -m playwright install chromium
    python3 test.py

Set CHROME to use an existing Chromium executable. The build checks and tests the Blood package and embeds core.wasm in prototype.js. The browser test exercises the compiled module, byte comparisons, reloading, empty files, partial blocks, run boundaries, truncation and viewport widths.

## Legacy TFP1 wire format (read only)

The host splits files into 256 KiB blocks. SHA-256 selects candidates. Blood checks equality before reuse and stores runs as count/value byte pairs (1–255), falling back to raw bytes if compression would not shrink the block.

1. ASCII TFP1 and a little-endian u32 JSON byte length.
2. UTF-8 JSON pair [blocks, files]. Each block is [originalLength, storedLength]. Each file is [name, orderedZeroBasedBlockIds].
3. Concatenated block payloads in table order. Equal lengths indicate raw storage.
4. SHA-256 of all preceding bytes (32 binary bytes). This detects damage but provides no authentication.

This is an in-memory archive, limited to 128 files, 32 MiB logical data and a 256 KiB index. No paths, timestamps, permissions, encryption, crash recovery, OS mounting, Zstandard or neural codec yet. It is separate from the proposed TFS1 disk format. Keep backups. Do not rely on prototype archives for long-term storage.

## TFP2 writer and reader

The new writer selects the shortest of raw bytes, Blood RLE and Zstandard level 7 for each unique block. The independent Zstandard module in zstd.js comes from @bokuweb/zstd-wasm 0.0.28 (dist/web/zstd.wasm). See THIRD_PARTY.txt. Keep both scripts beside index.html for offline operation. Blood still owns byte comparison and RLE. The JS host implements adaptive selection, indexing and optional Gear-style splitting at 64–256 KiB. Fixed 256 KiB blocks remain the default.

TFP2 keeps the 8-byte prefix and SHA-256 trailer with new magic TFP2. All directory integers are little-endian. Two u16 counts (blocks, files) precede block descriptors (u32 original bytes, u32 stored bytes, u8 codec 0 raw / 1 RLE / 2 Zstd). Each file has u16 UTF-8 byte length, name bytes, u16 reference count and u16 block IDs. The reader limits total references to 640. Older readers cannot open TFP2.

To benchmark a local file in both modes, run BENCHMARK=/path/to/file python3 test.py. The test reopens the archive and compares the extracted file byte for byte.
