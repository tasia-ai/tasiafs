# TasiaFS • Blood prototype 0.4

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

The legacy format is an in-memory archive, limited to 128 files, 32 MiB logical data and a 256 KiB index. No paths, timestamps, permissions, encryption, crash recovery, OS mounting, Zstandard or neural codec yet. It is separate from the proposed TFS1 disk format. Keep backups. Do not rely on prototype archives for long-term storage.

## TFP2 legacy reader and baseline

The new writer selects the shortest of raw bytes, Blood RLE and Zstandard level 7 for each unique block. The independent Zstandard module in zstd.js comes from @bokuweb/zstd-wasm 0.0.28 (dist/web/zstd.wasm). See THIRD_PARTY.txt. Keep all five scripts beside index.html for offline operation. Blood still owns byte comparison and RLE. The JS host implements adaptive selection, indexing and optional Gear-style splitting at 64–256 KiB. Fixed 256 KiB blocks remain the default.

TFP2 keeps the 8-byte prefix and SHA-256 trailer with new magic TFP2. All directory integers are little-endian. Two u16 counts (blocks, files) precede block descriptors (u32 original bytes, u32 stored bytes, u8 codec 0 raw / 1 RLE / 2 Zstd). Each file has u16 UTF-8 byte length, name bytes, u16 reference count and u16 block IDs. The reader limits total references to 640. Older readers cannot open TFP2.

To benchmark a local file in deep mode, run BENCHMARK=/path/to/file python3 test.py. The test reopens the archive and compares the extracted file byte for byte.

## TFP3 • reversible patches and bit prediction

The TFP3 writer retains the TFP2 layout and adds two codec IDs. The reader accepts TFP1, TFP2 and TFP3. Earlier readers cannot decode TFP3. The web inspector computes an equivalent TFP2 size for the same boundaries, references and directory by summing the shortest raw/RLE/Zstd candidates before trying the new methods.

* 3 — u16 little-endian earlier block ID followed by Zstandard-compressed XOR bytes. Blood computes the XOR transform in both directions. The writer samples 64 staggered offsets to screen equal-length candidates from the same position in earlier files. Only full encoded length decides whether a patch wins.
* 4 — experimental PAQ-inspired context mixing, implemented in predictor.js. A single adaptive neuron per bit position mixes estimates based on a binary prefix, one previous byte and a hashed two-byte history. A 32-bit arithmetic coder emits common high bytes and a final big-endian low bound. Each block starts from fixed weights and fresh context tables. No external weights, GGUF, GPU or training corpus. Deep mode spends more CPU and may save nothing.

The snapshot fixture modifies one byte per 4096 bytes in each of 16 copies of a deterministic 1 MiB buffer. The sensor fixture masks deterministic bytes to five bits. Both are synthetic workloads chosen to isolate specific mechanisms. Real media usually has much less redundancy. This is a prototype for trusted inputs, not durable storage.

## 0.4 • TFP4, GGUF and segmented TFSB archives

The writer uses TFP4 for inputs through 32 MiB and TFSB for larger inputs. TFP1–3 remain readable. Input is limited to 128 files. Browser memory, Blob storage and download limits still apply. The browser retains output Blobs until the next run or page close. This tool is for trusted inputs. Keep originals.

TFP4 adds codec 5. For each bit position the encoder counts transitions from 0 and 1 in the previous byte (initially zero). With a half-count prior it estimates the chance of a one, rounds to multiples of 1/65536 and clamps to [1,65535]/65536. The GGUF v3 file contains one F32 tensor, transition.weight, with two rows of eight probabilities. The schema is fixed to tasia_markov. The reader validates the exact header and weights. Run python3 proto/model.py with gguf 0.19.0 to regenerate the header. Each winning block starts with a 224-byte model followed by a binary arithmetic stream. All overhead counts in selection. No external weights or LLM runtime are required. The JS codec is independent of the Blood XOR, equality and RLE exports.

TFSB starts with magic TFSB, a little-endian u32 manifest length (maximum 16 MiB), UTF-8 JSON manifest, SHA-256 of that manifest and concatenated unique frames. Each file entry is [name, original size, frames]. Each 16 MiB segment (last may be shorter) has [encoded length, frame SHA-256 hex] or [0, earlier unique frame index]. Empty files have zero frames. Each unique segment contains one self-contained TFP4 file. Exact segment reuse works across files. Within a frame, normal block-level deduplication applies. Delta matching across different large-file segments is not implemented. Reads and verification operate in segments rather than allocating one array for the whole input.

Use LARGE=1 python3 test.py for the 128 MiB plus three bytes round trip, including repeated random segments and a truncated archive. Use BENCHMARK=/path/to/file python3 test.py for a local GGUF + mixer run. The same browser test covers the 64 MiB example when LARGE is set.
