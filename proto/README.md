# TasiaFS • Blood prototype 1.0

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

The new writer selects the shortest of raw bytes, Blood RLE and Zstandard level 7 for each unique block. The independent Zstandard module in zstd.js comes from @bokuweb/zstd-wasm 0.0.28 (dist/web/zstd.wasm). See THIRD_PARTY.txt. Keep all ten scripts beside index.html for offline operation. Blood still owns byte comparison and RLE. The JS host implements adaptive selection, indexing and optional Gear-style splitting at 64–256 KiB. Fixed 256 KiB blocks remain the default.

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

## 0.5 • TFM5 reversible MP4 layout

For a single classic MP4 through 32 MiB, the browser tries a second archive and compares exact total sizes. Larger files continue through TFSB. Unsupported inputs use the normal writer. No re-encoding, media decoding, external dictionary or source file is required for restoration.

The parser accepts a single contiguous mdat with a 32-bit size, up to 256 KiB of other boxes, and one to eight tracks with stsz variable sizes, stsc and stco. It verifies sample coverage with no gaps or overlaps. The encoder removes the mdat box from the metadata, transposes sample size words and stores chunk positions as per-track differences in global chunk rank. Chunk order and sample lengths recover absolute offsets. Track-specific planes group the first W and last 12 non-overlapping bytes of samples by column. AVC's first four bytes are XORed against the expected single-unit length. The residual preserves exceptions. Remaining bytes stay in sample order per track. Fast mode compares W = 16 and 36. Deep mode tries 12, 16, 24, 36, 48 and 64 and also evaluates bit mixing on non-AVC residuals.

TFM5 uses big-endian fields. Magic (4), W (1), original mdat offset (4), original size (4), name length (2), record count (2), UTF-8 name, then descriptors with mode (1), raw length (4) and stored length (4). Payloads follow in order, first metadata, then each track's column plane and up to 256 KiB per residual block. Modes 0, 1, 2 mean raw, Zstd and bit mixer. SHA-256 covers all preceding bytes. Keep backups. Readers before 0.5 cannot open TFM5.

Run node test-mp4.cjs with Node 24 and ffmpeg with libx264 for generated audio/video checks, both metadata placements, fragmented-file fallback and truncation. BENCHMARK=/path/to/video.mp4 python3 test.py also reopens the browser download and checks every byte.

## 0.6 • general-purpose search

TFP6 retains the TFP4 frame layout. The reader also opens TFP1–4, TFM5 and TFSB. Codecs 6, 8 and 9 prefix the payload with a big-endian u32. For 6 this stores the stride (1–256) plus 256 if a second pass was used. Blood computes byte differences modulo 256 and reverses them after Zstd decompression. The writer ranks widths using differences in the first 4096 bytes. Codec 10 replaces decimal runs up to nine digits with same-width differences from the preceding row (modulo the field width), then applies Zstd. Leading zeros are preserved.

Maximum search adds codec 7, an adaptive logistic mixer with contexts of zero to six bytes and a binary arithmetic coder. Codecs 8 and 9 store the primary row of a cyclic Burrows–Wheeler transform followed by move-to-front ranks coded with Zstd or codec 7. Maximum search is CPU intensive and independent of Deep mode. Trials only replace the current block when the result including side information is smaller. Empty and incompressible inputs can still grow due to framing. The AI component learns on previously seen bits during encoding and decoding. No network or external model is required.

### Size benchmark

From a full git clone with Python 3, Node 24 and the Linux KGB Archiver v1.0 CLI (Debian kgb 1.0b4+ds-14.1), run the following in a fresh directory under the project root. The fixture script reads the 0.5 HTML and README directly from git history. The filename english.txt denotes that concatenation. Other fixtures include the shipped Zstd WebAssembly module, deterministic random bytes and two synthetic numerical patterns.

    python3 fixtures.py samples
    node benchmark.cjs samples/{english.txt,zstd.wasm,measurements.csv,points.bin,noise.bin}
    cd samples
    for level in 3 9; do
      mkdir "restore-$level"
      for file in english.txt zstd.wasm measurements.csv points.bin noise.bin; do
        kgb "-$level" "$file.$level.kgb" "$file"
        (cd "restore-$level" && kgb "../$file.$level.kgb" && cmp "$file" "../$file")
        wc -c "$file" "$file.$level.kgb"
      done
    done

Use Bash for the brace expansion. KGB −9 can require about 1.6 GB of memory. Each input is processed separately. No timing or memory comparison is implied. The mixed demo on the website instead combines the two numerical inputs and a shorter noise block into one archive.

## 0.7 • learning across files

With sharing enabled and 2–128 files totaling up to 8 MiB, the writer compares the complete standard archive with a TFC7 solid archive. Above that size it uses the standard path. Files are grouped by a greedy similarity estimate over sampled four-byte fingerprints. The encoder also tries the original order. Fingerprints only guide ordering. They never substitute for file contents.

The TFC7 prefix is four ASCII magic bytes, a mode byte and a little-endian u32 uncompressed stream length. A compressed stream follows, then SHA-256 over prefix and compressed bytes. The uncompressed stream starts with a u8 count. Each directory entry has a u8 original position, unsigned LEB128 UTF-8 name length, name bytes and unsigned LEB128 file size. File bodies follow in directory order. The reader restores original selection order. The dictionary is implicit in prior decoded bytes. No external weights are required. A shared stream must be decoded as a unit.

Mode 0 uses Zstandard level 12 or level 19 in Maximum search. For streams through 512 KiB including metadata, Maximum search also tests the order selected by Zstandard with the context mixer (1), BWT and context mixer (2), and the learned long-match predictor (3). The last model mixes 12 features using online weight updates. It tracks prior occurrences of a four-byte context and continues predicting from a matching passage until the prediction fails. Both sides start with identical state. The browser's source demo retrieves six public scripts from the same site. File picker operations stay local.

### Reproduce the six real collections

Use a full clone, Linux, Python 3, Node 24 and Debian kgb 1.0b4+ds-14.1 (KGB Archiver v1.0). Run the following in Bash from the repository root. The script checks real-inputs.sha256 before benchmarking. System files vary by installation. A mismatch means a different corpus and the numbers cannot be compared directly. The manifest contains hashes and relative filenames only. The seven site revisions are read from git. No generated inputs or user media enter this comparison.

    set -eu
    export LC_ALL=C
    python3 real-inputs.py collections
    node collections.cjs collections/*
    for folder in collections/*; do
      group=$(basename "$folder")
      mkdir "restore-$group"
      (cd "$folder" && kgb -9 "../../$group.kgb" *)
      (cd "restore-$group" && kgb "../$group.kgb")
      diff -qr "$folder" "restore-$group"
      wc -c "$group.kgb"
    done

The Node runner verifies filenames, order and all restored bytes. Columns are group, file count, original bytes, standard bytes, shared bytes, winning archive bytes and winning mode. Both encoders receive the same basenames in byte-sorted order, one archive per group. All headers and checksums are included. TasiaFS evaluates fixed blocks with GGUF and Maximum search enabled, Deep mode off. KGB −9 can use around 1.6 GB. These collections informed tuning and are not held-out evaluation data. Results are specific to this corpus and say nothing about relative runtime.

## 0.8 • extended prediction and portable builds

Maximum search now tries an additional model on independent blocks and solid streams. Word history, byte classes, nonadjacent bytes and periodic offsets feed two online weight tables. It wins only when its encoded representation is smaller. TFC8 mode 4 and TFP8 codec 11 identify the new streams. Existing readers for earlier formats are retained. The benchmarks use the same 127 inputs as 0.7, including the same seven historical website files. This is a development dataset. No external model files are required.

### Downloads

From the repository root run python3 desktop/bundle.py to build TasiaFS-1.0.html or python3 desktop/package.py with ziglang 0.13.0 to also build the Windows x64 ZIP. SHA256SUMS.txt covers the published downloads. The HTML embeds all JS, WebAssembly and third-party notices. File data stays local. The launcher writes the bundled app under LocalAppData and tries Edge app mode, then the default HTML application. It is unsigned. The offline app was browser-tested with networking disabled. The Windows launcher was cross-compiled and checked for the embedded bytes, but was not run on Windows. The prototype archives files and cannot mount volumes.

### KGB Archiver 2 source experiment

[SourceForge, KGB Archiver 2 beta 2](https://sourceforge.net/projects/kgbarchiver/files/KGB%20Archiver%202/2.0%20beta%202/) offers KGB_Archiver_2beta2_src.zip. The copy inspected had SHA-256 a2adc43f05d7fe03ef9f0cdee072cc5704ef939f055e8240bf9fd97db854ca7a. The PAQ7 engine in paq7/paq7.cpp was tested separately with a local stream harness, with NOASM, GNU C++98, -O3, -fwrapv and MEM set to 0x4000 shifted left by 9 before encoder construction. No PAQ7 code is included in TasiaFS.

For each group we concatenated the original contents in LC_ALL=C basename order. A fresh process compressed the stream, flushed it, and another process decoded the known number of bytes. All decoded streams matched via cmp. This experiment excludes the file list and KGB container. It does not measure the Windows application's archive output and should not be ranked against complete TasiaFS archives.

## 0.9 • online prediction and reversible GGUF transforms

The standard and shared archive readers remain available. Blood/WebAssembly provides the existing core. The new experiments run in JavaScript. No remote inference, pretrained LLM or separate dictionary is required. The model sizes describe a sparse online logistic predictor with 524,288 or 8,388,608 Float32 weights. Both use the same context features, a 16 MiB count table, a 2 MiB position table and additional scratch space. Peak memory exceeds the weight size. The predictor estimates each bit from previous bits. Encoder and decoder initialize the same weights and apply the same updates. The base mixer trains independently of the residual predictor. Trials compare complete byte lengths and ties keep the earlier candidate.

Smart mode tries the 2 MiB predictor on ordinary groups up to 2 MiB, and uses specialized trials on eligible MP4 and GGUF files. Forced AI trials cover groups up to 32 MiB. Larger inputs still use the standard packer. Use Compare both with Maximum, GGUF, shared history and MP4 layouts on for the most extensive search. The full search can take minutes and needs a desktop browser with adequate memory. Retain the original files. No cross-platform guarantee is made for experimental floating-point codecs.

* TFA9 uses the collection index for one or more files, a model-size byte, a little-endian decoded length and an arithmetic-coded payload.
* TFM9 retains the MP4 sample permutation. Modes 3 and 4 identify learned metadata or sample-boundary records. The audio and video are never transcoded.
* TFG9 tries a repeated byte range, a learned prefix of up to 16 KiB, and range coding on transformed 32-bit words. Its stride predictor can code word differences without converting bit patterns to floats.
* TFQ9 scans little-endian GGUF v3 descriptors for compatible Q4_0 and Q8_0 matrices with the same shape. It saves the offsets and block count, estimates scales and nibbles, and preserves every correction. A recurring column template can be reconstructed from the last 128 rows. The tail separates likely scale bytes. The first up to 512 KiB before the pair uses the online predictor. Other bytes use independent Zstandard or stored chunks. Some models have no compatible matrix pair or no useful correlation.
* All four formats include SHA-256 over the preceding archive bytes. This detects accidental damage. It does not authenticate the sender.

### Reproduce the benchmarks

Run Node 24 from the repository root. Supply flat directories, one per archive. The runner includes original basenames. Place each large single file in its own directory. Each test extracts the candidate and compares all filenames and bytes. Timings are milliseconds from a single run, with other processes active. The first line is encode time. The verification line includes encoding and decoding.

```sh
node ai09.cjs ./collection
MIB=2 node ai09.cjs ./collection
MIB=32 node ai09.cjs ./collection
FLOAT=1 MIB=2 node ai09.cjs ./gguf
QUANT=1 MIB=32 node ai09.cjs ./paired-gguf
MP=1 MIB=2 node ai09.cjs ./video
```

Repeat each specialized test with both MIB values. An unsupported specialized trial can be skipped. Use the smallest complete archive for each group. The default benchmark uses the 0.8 maximum block and solid trials plus the deep MP4 layout search. KGB means Linux KGB Archiver v1 at -9 with one archive per directory and the same sorted basenames. This comparison excludes the v2 beta. The nine small sets and both GGUF inputs informed development. They are unsuitable for estimating average savings on arbitrary files.

The GGUF models are in [ggml-org/models](https://huggingface.co/ggml-org/models/tree/main/tinyllamas). For matching sizes use the recorded local filenames.

| Download | Local basename | SHA-256 |
| --- | --- | --- |
| stories260K.gguf | stories.gguf | 270cba1bd5109f42d03350f60406024560464db173c0e387d91f0426d3bd256d |
| stories15M-q4_0.gguf | stories15M-q4_0.gguf | 66967fbece6dbe97886593fdbb73589584927e29119ec31f08090732d1861739 |

The MP4 is private. The repository includes aggregate measurements only. The six old collections use real-inputs.py. The other three use installed Python 3.13 asyncio modules, 64x64 hicolor application PNGs, and Linux cut, sort, uniq and wc. Check input hashes against real-inputs-09.sha256.

## 1.0 • bounded program synthesis

The encoder searches a small instruction language on a single input up to 32 MiB. Search is heuristic. The result is the smallest measured candidate in that search, with no global optimality guarantee. The JavaScript search runs alongside the existing Blood/WebAssembly core. The decoder only accepts defined operations. It never evaluates archive bytes as code.

A generic record can store literals, apply a learned integer recurrence with sparse indexed exceptions, or decompress a residual and reverse up to two filters. An affine instruction saves a seed of length k and coefficients a and b. Subsequent bytes follow (a × byte[i−k] + b) modulo 256 except at explicit edits. Stride filters cover modular differences, XOR, deinterleaving and second differences. An online ridge regression model learns probe costs from entropy, repeated bytes and other features. It ranks two-filter sequences. The best ranked sequences enter actual coding trials. Reconstruction only needs the selected program and residual data. No saved regression model is required.

Additional layouts reconstruct a sample permutation, copy an exact repeated range, or reverse paired GGUF weight prediction. The encoder tries several MP4 widths or float split points. Quantized regions get separate coding decisions. Adaptive residual modes learn the next bit from a prefix and recent error magnitudes with different forgetting rates. This includes arithmetic coding and is distinct from the regression search. In the three recorded tests the learned two-filter proposals and the affine rule never won. Region coding and layout choices account for the observed gains. These are development results.

TFI1 begins with its four magic bytes. Unsigned variable-length integers use seven low bits per byte and the high bit for continuation. It stores a length-prefixed UTF-8 basename, logical size, layout number, layout parameters, record count and original SHA-256. Each record stores its output and payload lengths, codec, filter count, operation/stride pairs and payload. The last 32 bytes contain SHA-256 of all preceding bytes. The decoder checks both digests. Neither digest authenticates who created the archive. Keep a separate backup.

### Node 24 commands

Run in the repository root. The CLI writes a new file only and refuses to overwrite an existing one. The browser also compares with the enabled older codecs. The CLI isolates the recipe trial.

```sh
node recipe.cjs pack input.bin trial.tfs
node recipe.cjs verify trial.tfs input.bin
node recipe.cjs restore trial.tfs recovered.bin
node recipe.cjs control input.bin fixed.tfs
node test-recipe.cjs
```

The fixed control disables filter synthesis, the affine search and the adaptive residual modes. It fixes the MP4 width at 36, uses a 16 KiB float prefix, and uses the previous fixed chunk boundaries for paired weights. It retains existing codec selection. This is a joint control and cannot isolate a benefit from the regression model alone. See results-10.csv for all archive sizes, including checksums and instructions. The same three single files and names were used as in 0.9. The original verified KGB v1 -9 results were reused after comparing the extracted files with the current inputs. The private video is excluded from this repository.
