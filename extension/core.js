"use strict";
(() => {
  var __create = Object.create;
  var __defProp = Object.defineProperty;
  var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
  var __getOwnPropNames = Object.getOwnPropertyNames;
  var __getProtoOf = Object.getPrototypeOf;
  var __hasOwnProp = Object.prototype.hasOwnProperty;
  var __require = /* @__PURE__ */ ((x) => typeof require !== "undefined" ? require : typeof Proxy !== "undefined" ? new Proxy(x, {
    get: (a, b) => (typeof require !== "undefined" ? require : a)[b]
  }) : x)(function(x) {
    if (typeof require !== "undefined") return require.apply(this, arguments);
    throw Error('Dynamic require of "' + x + '" is not supported');
  });
  var __esm = (fn, res, err) => function __init() {
    if (err) throw err[0];
    try {
      return fn && (res = (0, fn[__getOwnPropNames(fn)[0]])(fn = 0)), res;
    } catch (e) {
      throw err = [e], e;
    }
  };
  var __commonJS = (cb, mod) => function __require2() {
    try {
      return mod || (0, cb[__getOwnPropNames(cb)[0]])((mod = { exports: {} }).exports, mod), mod.exports;
    } catch (e) {
      throw mod = 0, e;
    }
  };
  var __copyProps = (to, from, except, desc) => {
    if (from && typeof from === "object" || typeof from === "function") {
      for (let key of __getOwnPropNames(from))
        if (!__hasOwnProp.call(to, key) && key !== except)
          __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
    }
    return to;
  };
  var __toESM = (mod, isNodeMode, target) => (target = mod != null ? __create(__getProtoOf(mod)) : {}, __copyProps(
    // If the importer is in node compatibility mode or this is not an ESM
    // file that has been converted to a CommonJS file using a Babel-
    // compatible transform (i.e. "__esModule" has not been set), then set
    // "default" to the CommonJS "module.exports" for node compatibility.
    isNodeMode || !mod || !mod.__esModule ? __defProp(target, "default", { value: mod, enumerable: true }) : target,
    mod
  ));

  // extension/shim/process-global.js
  var env, process;
  var init_process_global = __esm({
    "extension/shim/process-global.js"() {
      env = new Proxy({}, {
        get(_t, k) {
          const e = typeof globalThis !== "undefined" && globalThis.__OJ_ENV__ || {};
          const v = e[String(k)];
          return v === void 0 ? void 0 : v;
        },
        has(_t, k) {
          const e = typeof globalThis !== "undefined" && globalThis.__OJ_ENV__ || {};
          return String(k) in e;
        }
      });
      process = {
        env,
        pid: 0,
        platform: "browser",
        version: "v22.0.0",
        nextTick: (fn, ...args) => Promise.resolve().then(() => fn(...args))
      };
    }
  });

  // node_modules/base64-js/index.js
  var require_base64_js = __commonJS({
    "node_modules/base64-js/index.js"(exports) {
      "use strict";
      init_buffer_global();
      init_process_global();
      exports.byteLength = byteLength;
      exports.toByteArray = toByteArray;
      exports.fromByteArray = fromByteArray;
      var lookup = [];
      var revLookup = [];
      var Arr = typeof Uint8Array !== "undefined" ? Uint8Array : Array;
      var code = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
      for (i = 0, len = code.length; i < len; ++i) {
        lookup[i] = code[i];
        revLookup[code.charCodeAt(i)] = i;
      }
      var i;
      var len;
      revLookup["-".charCodeAt(0)] = 62;
      revLookup["_".charCodeAt(0)] = 63;
      function getLens(b64) {
        var len2 = b64.length;
        if (len2 % 4 > 0) {
          throw new Error("Invalid string. Length must be a multiple of 4");
        }
        var validLen = b64.indexOf("=");
        if (validLen === -1) validLen = len2;
        var placeHoldersLen = validLen === len2 ? 0 : 4 - validLen % 4;
        return [validLen, placeHoldersLen];
      }
      function byteLength(b64) {
        var lens = getLens(b64);
        var validLen = lens[0];
        var placeHoldersLen = lens[1];
        return (validLen + placeHoldersLen) * 3 / 4 - placeHoldersLen;
      }
      function _byteLength(b64, validLen, placeHoldersLen) {
        return (validLen + placeHoldersLen) * 3 / 4 - placeHoldersLen;
      }
      function toByteArray(b64) {
        var tmp;
        var lens = getLens(b64);
        var validLen = lens[0];
        var placeHoldersLen = lens[1];
        var arr = new Arr(_byteLength(b64, validLen, placeHoldersLen));
        var curByte = 0;
        var len2 = placeHoldersLen > 0 ? validLen - 4 : validLen;
        var i2;
        for (i2 = 0; i2 < len2; i2 += 4) {
          tmp = revLookup[b64.charCodeAt(i2)] << 18 | revLookup[b64.charCodeAt(i2 + 1)] << 12 | revLookup[b64.charCodeAt(i2 + 2)] << 6 | revLookup[b64.charCodeAt(i2 + 3)];
          arr[curByte++] = tmp >> 16 & 255;
          arr[curByte++] = tmp >> 8 & 255;
          arr[curByte++] = tmp & 255;
        }
        if (placeHoldersLen === 2) {
          tmp = revLookup[b64.charCodeAt(i2)] << 2 | revLookup[b64.charCodeAt(i2 + 1)] >> 4;
          arr[curByte++] = tmp & 255;
        }
        if (placeHoldersLen === 1) {
          tmp = revLookup[b64.charCodeAt(i2)] << 10 | revLookup[b64.charCodeAt(i2 + 1)] << 4 | revLookup[b64.charCodeAt(i2 + 2)] >> 2;
          arr[curByte++] = tmp >> 8 & 255;
          arr[curByte++] = tmp & 255;
        }
        return arr;
      }
      function tripletToBase64(num) {
        return lookup[num >> 18 & 63] + lookup[num >> 12 & 63] + lookup[num >> 6 & 63] + lookup[num & 63];
      }
      function encodeChunk(uint8, start, end) {
        var tmp;
        var output = [];
        for (var i2 = start; i2 < end; i2 += 3) {
          tmp = (uint8[i2] << 16 & 16711680) + (uint8[i2 + 1] << 8 & 65280) + (uint8[i2 + 2] & 255);
          output.push(tripletToBase64(tmp));
        }
        return output.join("");
      }
      function fromByteArray(uint8) {
        var tmp;
        var len2 = uint8.length;
        var extraBytes = len2 % 3;
        var parts = [];
        var maxChunkLength = 16383;
        for (var i2 = 0, len22 = len2 - extraBytes; i2 < len22; i2 += maxChunkLength) {
          parts.push(encodeChunk(uint8, i2, i2 + maxChunkLength > len22 ? len22 : i2 + maxChunkLength));
        }
        if (extraBytes === 1) {
          tmp = uint8[len2 - 1];
          parts.push(
            lookup[tmp >> 2] + lookup[tmp << 4 & 63] + "=="
          );
        } else if (extraBytes === 2) {
          tmp = (uint8[len2 - 2] << 8) + uint8[len2 - 1];
          parts.push(
            lookup[tmp >> 10] + lookup[tmp >> 4 & 63] + lookup[tmp << 2 & 63] + "="
          );
        }
        return parts.join("");
      }
    }
  });

  // node_modules/ieee754/index.js
  var require_ieee754 = __commonJS({
    "node_modules/ieee754/index.js"(exports) {
      init_buffer_global();
      init_process_global();
      exports.read = function(buffer, offset, isLE, mLen, nBytes) {
        var e, m;
        var eLen = nBytes * 8 - mLen - 1;
        var eMax = (1 << eLen) - 1;
        var eBias = eMax >> 1;
        var nBits = -7;
        var i = isLE ? nBytes - 1 : 0;
        var d = isLE ? -1 : 1;
        var s = buffer[offset + i];
        i += d;
        e = s & (1 << -nBits) - 1;
        s >>= -nBits;
        nBits += eLen;
        for (; nBits > 0; e = e * 256 + buffer[offset + i], i += d, nBits -= 8) {
        }
        m = e & (1 << -nBits) - 1;
        e >>= -nBits;
        nBits += mLen;
        for (; nBits > 0; m = m * 256 + buffer[offset + i], i += d, nBits -= 8) {
        }
        if (e === 0) {
          e = 1 - eBias;
        } else if (e === eMax) {
          return m ? NaN : (s ? -1 : 1) * Infinity;
        } else {
          m = m + Math.pow(2, mLen);
          e = e - eBias;
        }
        return (s ? -1 : 1) * m * Math.pow(2, e - mLen);
      };
      exports.write = function(buffer, value, offset, isLE, mLen, nBytes) {
        var e, m, c;
        var eLen = nBytes * 8 - mLen - 1;
        var eMax = (1 << eLen) - 1;
        var eBias = eMax >> 1;
        var rt = mLen === 23 ? Math.pow(2, -24) - Math.pow(2, -77) : 0;
        var i = isLE ? 0 : nBytes - 1;
        var d = isLE ? 1 : -1;
        var s = value < 0 || value === 0 && 1 / value < 0 ? 1 : 0;
        value = Math.abs(value);
        if (isNaN(value) || value === Infinity) {
          m = isNaN(value) ? 1 : 0;
          e = eMax;
        } else {
          e = Math.floor(Math.log(value) / Math.LN2);
          if (value * (c = Math.pow(2, -e)) < 1) {
            e--;
            c *= 2;
          }
          if (e + eBias >= 1) {
            value += rt / c;
          } else {
            value += rt * Math.pow(2, 1 - eBias);
          }
          if (value * c >= 2) {
            e++;
            c /= 2;
          }
          if (e + eBias >= eMax) {
            m = 0;
            e = eMax;
          } else if (e + eBias >= 1) {
            m = (value * c - 1) * Math.pow(2, mLen);
            e = e + eBias;
          } else {
            m = value * Math.pow(2, eBias - 1) * Math.pow(2, mLen);
            e = 0;
          }
        }
        for (; mLen >= 8; buffer[offset + i] = m & 255, i += d, m /= 256, mLen -= 8) {
        }
        e = e << mLen | m;
        eLen += mLen;
        for (; eLen > 0; buffer[offset + i] = e & 255, i += d, e /= 256, eLen -= 8) {
        }
        buffer[offset + i - d] |= s * 128;
      };
    }
  });

  // node_modules/buffer/index.js
  var require_buffer = __commonJS({
    "node_modules/buffer/index.js"(exports) {
      "use strict";
      init_buffer_global();
      init_process_global();
      var base64 = require_base64_js();
      var ieee754 = require_ieee754();
      var customInspectSymbol = typeof Symbol === "function" && typeof Symbol["for"] === "function" ? Symbol["for"]("nodejs.util.inspect.custom") : null;
      exports.Buffer = Buffer3;
      exports.SlowBuffer = SlowBuffer;
      exports.INSPECT_MAX_BYTES = 50;
      var K_MAX_LENGTH = 2147483647;
      exports.kMaxLength = K_MAX_LENGTH;
      Buffer3.TYPED_ARRAY_SUPPORT = typedArraySupport();
      if (!Buffer3.TYPED_ARRAY_SUPPORT && typeof console !== "undefined" && typeof console.error === "function") {
        console.error(
          "This browser lacks typed array (Uint8Array) support which is required by `buffer` v5.x. Use `buffer` v4.x if you require old browser support."
        );
      }
      function typedArraySupport() {
        try {
          const arr = new Uint8Array(1);
          const proto = { foo: function() {
            return 42;
          } };
          Object.setPrototypeOf(proto, Uint8Array.prototype);
          Object.setPrototypeOf(arr, proto);
          return arr.foo() === 42;
        } catch (e) {
          return false;
        }
      }
      Object.defineProperty(Buffer3.prototype, "parent", {
        enumerable: true,
        get: function() {
          if (!Buffer3.isBuffer(this)) return void 0;
          return this.buffer;
        }
      });
      Object.defineProperty(Buffer3.prototype, "offset", {
        enumerable: true,
        get: function() {
          if (!Buffer3.isBuffer(this)) return void 0;
          return this.byteOffset;
        }
      });
      function createBuffer(length) {
        if (length > K_MAX_LENGTH) {
          throw new RangeError('The value "' + length + '" is invalid for option "size"');
        }
        const buf = new Uint8Array(length);
        Object.setPrototypeOf(buf, Buffer3.prototype);
        return buf;
      }
      function Buffer3(arg, encodingOrOffset, length) {
        if (typeof arg === "number") {
          if (typeof encodingOrOffset === "string") {
            throw new TypeError(
              'The "string" argument must be of type string. Received type number'
            );
          }
          return allocUnsafe(arg);
        }
        return from(arg, encodingOrOffset, length);
      }
      Buffer3.poolSize = 8192;
      function from(value, encodingOrOffset, length) {
        if (typeof value === "string") {
          return fromString(value, encodingOrOffset);
        }
        if (ArrayBuffer.isView(value)) {
          return fromArrayView(value);
        }
        if (value == null) {
          throw new TypeError(
            "The first argument must be one of type string, Buffer, ArrayBuffer, Array, or Array-like Object. Received type " + typeof value
          );
        }
        if (isInstance(value, ArrayBuffer) || value && isInstance(value.buffer, ArrayBuffer)) {
          return fromArrayBuffer(value, encodingOrOffset, length);
        }
        if (typeof SharedArrayBuffer !== "undefined" && (isInstance(value, SharedArrayBuffer) || value && isInstance(value.buffer, SharedArrayBuffer))) {
          return fromArrayBuffer(value, encodingOrOffset, length);
        }
        if (typeof value === "number") {
          throw new TypeError(
            'The "value" argument must not be of type number. Received type number'
          );
        }
        const valueOf = value.valueOf && value.valueOf();
        if (valueOf != null && valueOf !== value) {
          return Buffer3.from(valueOf, encodingOrOffset, length);
        }
        const b = fromObject(value);
        if (b) return b;
        if (typeof Symbol !== "undefined" && Symbol.toPrimitive != null && typeof value[Symbol.toPrimitive] === "function") {
          return Buffer3.from(value[Symbol.toPrimitive]("string"), encodingOrOffset, length);
        }
        throw new TypeError(
          "The first argument must be one of type string, Buffer, ArrayBuffer, Array, or Array-like Object. Received type " + typeof value
        );
      }
      Buffer3.from = function(value, encodingOrOffset, length) {
        return from(value, encodingOrOffset, length);
      };
      Object.setPrototypeOf(Buffer3.prototype, Uint8Array.prototype);
      Object.setPrototypeOf(Buffer3, Uint8Array);
      function assertSize(size) {
        if (typeof size !== "number") {
          throw new TypeError('"size" argument must be of type number');
        } else if (size < 0) {
          throw new RangeError('The value "' + size + '" is invalid for option "size"');
        }
      }
      function alloc(size, fill, encoding) {
        assertSize(size);
        if (size <= 0) {
          return createBuffer(size);
        }
        if (fill !== void 0) {
          return typeof encoding === "string" ? createBuffer(size).fill(fill, encoding) : createBuffer(size).fill(fill);
        }
        return createBuffer(size);
      }
      Buffer3.alloc = function(size, fill, encoding) {
        return alloc(size, fill, encoding);
      };
      function allocUnsafe(size) {
        assertSize(size);
        return createBuffer(size < 0 ? 0 : checked(size) | 0);
      }
      Buffer3.allocUnsafe = function(size) {
        return allocUnsafe(size);
      };
      Buffer3.allocUnsafeSlow = function(size) {
        return allocUnsafe(size);
      };
      function fromString(string, encoding) {
        if (typeof encoding !== "string" || encoding === "") {
          encoding = "utf8";
        }
        if (!Buffer3.isEncoding(encoding)) {
          throw new TypeError("Unknown encoding: " + encoding);
        }
        const length = byteLength(string, encoding) | 0;
        let buf = createBuffer(length);
        const actual = buf.write(string, encoding);
        if (actual !== length) {
          buf = buf.slice(0, actual);
        }
        return buf;
      }
      function fromArrayLike(array) {
        const length = array.length < 0 ? 0 : checked(array.length) | 0;
        const buf = createBuffer(length);
        for (let i = 0; i < length; i += 1) {
          buf[i] = array[i] & 255;
        }
        return buf;
      }
      function fromArrayView(arrayView) {
        if (isInstance(arrayView, Uint8Array)) {
          const copy = new Uint8Array(arrayView);
          return fromArrayBuffer(copy.buffer, copy.byteOffset, copy.byteLength);
        }
        return fromArrayLike(arrayView);
      }
      function fromArrayBuffer(array, byteOffset, length) {
        if (byteOffset < 0 || array.byteLength < byteOffset) {
          throw new RangeError('"offset" is outside of buffer bounds');
        }
        if (array.byteLength < byteOffset + (length || 0)) {
          throw new RangeError('"length" is outside of buffer bounds');
        }
        let buf;
        if (byteOffset === void 0 && length === void 0) {
          buf = new Uint8Array(array);
        } else if (length === void 0) {
          buf = new Uint8Array(array, byteOffset);
        } else {
          buf = new Uint8Array(array, byteOffset, length);
        }
        Object.setPrototypeOf(buf, Buffer3.prototype);
        return buf;
      }
      function fromObject(obj) {
        if (Buffer3.isBuffer(obj)) {
          const len = checked(obj.length) | 0;
          const buf = createBuffer(len);
          if (buf.length === 0) {
            return buf;
          }
          obj.copy(buf, 0, 0, len);
          return buf;
        }
        if (obj.length !== void 0) {
          if (typeof obj.length !== "number" || numberIsNaN(obj.length)) {
            return createBuffer(0);
          }
          return fromArrayLike(obj);
        }
        if (obj.type === "Buffer" && Array.isArray(obj.data)) {
          return fromArrayLike(obj.data);
        }
      }
      function checked(length) {
        if (length >= K_MAX_LENGTH) {
          throw new RangeError("Attempt to allocate Buffer larger than maximum size: 0x" + K_MAX_LENGTH.toString(16) + " bytes");
        }
        return length | 0;
      }
      function SlowBuffer(length) {
        if (+length != length) {
          length = 0;
        }
        return Buffer3.alloc(+length);
      }
      Buffer3.isBuffer = function isBuffer(b) {
        return b != null && b._isBuffer === true && b !== Buffer3.prototype;
      };
      Buffer3.compare = function compare(a, b) {
        if (isInstance(a, Uint8Array)) a = Buffer3.from(a, a.offset, a.byteLength);
        if (isInstance(b, Uint8Array)) b = Buffer3.from(b, b.offset, b.byteLength);
        if (!Buffer3.isBuffer(a) || !Buffer3.isBuffer(b)) {
          throw new TypeError(
            'The "buf1", "buf2" arguments must be one of type Buffer or Uint8Array'
          );
        }
        if (a === b) return 0;
        let x = a.length;
        let y = b.length;
        for (let i = 0, len = Math.min(x, y); i < len; ++i) {
          if (a[i] !== b[i]) {
            x = a[i];
            y = b[i];
            break;
          }
        }
        if (x < y) return -1;
        if (y < x) return 1;
        return 0;
      };
      Buffer3.isEncoding = function isEncoding(encoding) {
        switch (String(encoding).toLowerCase()) {
          case "hex":
          case "utf8":
          case "utf-8":
          case "ascii":
          case "latin1":
          case "binary":
          case "base64":
          case "ucs2":
          case "ucs-2":
          case "utf16le":
          case "utf-16le":
            return true;
          default:
            return false;
        }
      };
      Buffer3.concat = function concat(list, length) {
        if (!Array.isArray(list)) {
          throw new TypeError('"list" argument must be an Array of Buffers');
        }
        if (list.length === 0) {
          return Buffer3.alloc(0);
        }
        let i;
        if (length === void 0) {
          length = 0;
          for (i = 0; i < list.length; ++i) {
            length += list[i].length;
          }
        }
        const buffer = Buffer3.allocUnsafe(length);
        let pos = 0;
        for (i = 0; i < list.length; ++i) {
          let buf = list[i];
          if (isInstance(buf, Uint8Array)) {
            if (pos + buf.length > buffer.length) {
              if (!Buffer3.isBuffer(buf)) buf = Buffer3.from(buf);
              buf.copy(buffer, pos);
            } else {
              Uint8Array.prototype.set.call(
                buffer,
                buf,
                pos
              );
            }
          } else if (!Buffer3.isBuffer(buf)) {
            throw new TypeError('"list" argument must be an Array of Buffers');
          } else {
            buf.copy(buffer, pos);
          }
          pos += buf.length;
        }
        return buffer;
      };
      function byteLength(string, encoding) {
        if (Buffer3.isBuffer(string)) {
          return string.length;
        }
        if (ArrayBuffer.isView(string) || isInstance(string, ArrayBuffer)) {
          return string.byteLength;
        }
        if (typeof string !== "string") {
          throw new TypeError(
            'The "string" argument must be one of type string, Buffer, or ArrayBuffer. Received type ' + typeof string
          );
        }
        const len = string.length;
        const mustMatch = arguments.length > 2 && arguments[2] === true;
        if (!mustMatch && len === 0) return 0;
        let loweredCase = false;
        for (; ; ) {
          switch (encoding) {
            case "ascii":
            case "latin1":
            case "binary":
              return len;
            case "utf8":
            case "utf-8":
              return utf8ToBytes(string).length;
            case "ucs2":
            case "ucs-2":
            case "utf16le":
            case "utf-16le":
              return len * 2;
            case "hex":
              return len >>> 1;
            case "base64":
              return base64ToBytes(string).length;
            default:
              if (loweredCase) {
                return mustMatch ? -1 : utf8ToBytes(string).length;
              }
              encoding = ("" + encoding).toLowerCase();
              loweredCase = true;
          }
        }
      }
      Buffer3.byteLength = byteLength;
      function slowToString(encoding, start, end) {
        let loweredCase = false;
        if (start === void 0 || start < 0) {
          start = 0;
        }
        if (start > this.length) {
          return "";
        }
        if (end === void 0 || end > this.length) {
          end = this.length;
        }
        if (end <= 0) {
          return "";
        }
        end >>>= 0;
        start >>>= 0;
        if (end <= start) {
          return "";
        }
        if (!encoding) encoding = "utf8";
        while (true) {
          switch (encoding) {
            case "hex":
              return hexSlice(this, start, end);
            case "utf8":
            case "utf-8":
              return utf8Slice(this, start, end);
            case "ascii":
              return asciiSlice(this, start, end);
            case "latin1":
            case "binary":
              return latin1Slice(this, start, end);
            case "base64":
              return base64Slice(this, start, end);
            case "ucs2":
            case "ucs-2":
            case "utf16le":
            case "utf-16le":
              return utf16leSlice(this, start, end);
            default:
              if (loweredCase) throw new TypeError("Unknown encoding: " + encoding);
              encoding = (encoding + "").toLowerCase();
              loweredCase = true;
          }
        }
      }
      Buffer3.prototype._isBuffer = true;
      function swap(b, n, m) {
        const i = b[n];
        b[n] = b[m];
        b[m] = i;
      }
      Buffer3.prototype.swap16 = function swap16() {
        const len = this.length;
        if (len % 2 !== 0) {
          throw new RangeError("Buffer size must be a multiple of 16-bits");
        }
        for (let i = 0; i < len; i += 2) {
          swap(this, i, i + 1);
        }
        return this;
      };
      Buffer3.prototype.swap32 = function swap32() {
        const len = this.length;
        if (len % 4 !== 0) {
          throw new RangeError("Buffer size must be a multiple of 32-bits");
        }
        for (let i = 0; i < len; i += 4) {
          swap(this, i, i + 3);
          swap(this, i + 1, i + 2);
        }
        return this;
      };
      Buffer3.prototype.swap64 = function swap64() {
        const len = this.length;
        if (len % 8 !== 0) {
          throw new RangeError("Buffer size must be a multiple of 64-bits");
        }
        for (let i = 0; i < len; i += 8) {
          swap(this, i, i + 7);
          swap(this, i + 1, i + 6);
          swap(this, i + 2, i + 5);
          swap(this, i + 3, i + 4);
        }
        return this;
      };
      Buffer3.prototype.toString = function toString() {
        const length = this.length;
        if (length === 0) return "";
        if (arguments.length === 0) return utf8Slice(this, 0, length);
        return slowToString.apply(this, arguments);
      };
      Buffer3.prototype.toLocaleString = Buffer3.prototype.toString;
      Buffer3.prototype.equals = function equals(b) {
        if (!Buffer3.isBuffer(b)) throw new TypeError("Argument must be a Buffer");
        if (this === b) return true;
        return Buffer3.compare(this, b) === 0;
      };
      Buffer3.prototype.inspect = function inspect() {
        let str = "";
        const max = exports.INSPECT_MAX_BYTES;
        str = this.toString("hex", 0, max).replace(/(.{2})/g, "$1 ").trim();
        if (this.length > max) str += " ... ";
        return "<Buffer " + str + ">";
      };
      if (customInspectSymbol) {
        Buffer3.prototype[customInspectSymbol] = Buffer3.prototype.inspect;
      }
      Buffer3.prototype.compare = function compare(target, start, end, thisStart, thisEnd) {
        if (isInstance(target, Uint8Array)) {
          target = Buffer3.from(target, target.offset, target.byteLength);
        }
        if (!Buffer3.isBuffer(target)) {
          throw new TypeError(
            'The "target" argument must be one of type Buffer or Uint8Array. Received type ' + typeof target
          );
        }
        if (start === void 0) {
          start = 0;
        }
        if (end === void 0) {
          end = target ? target.length : 0;
        }
        if (thisStart === void 0) {
          thisStart = 0;
        }
        if (thisEnd === void 0) {
          thisEnd = this.length;
        }
        if (start < 0 || end > target.length || thisStart < 0 || thisEnd > this.length) {
          throw new RangeError("out of range index");
        }
        if (thisStart >= thisEnd && start >= end) {
          return 0;
        }
        if (thisStart >= thisEnd) {
          return -1;
        }
        if (start >= end) {
          return 1;
        }
        start >>>= 0;
        end >>>= 0;
        thisStart >>>= 0;
        thisEnd >>>= 0;
        if (this === target) return 0;
        let x = thisEnd - thisStart;
        let y = end - start;
        const len = Math.min(x, y);
        const thisCopy = this.slice(thisStart, thisEnd);
        const targetCopy = target.slice(start, end);
        for (let i = 0; i < len; ++i) {
          if (thisCopy[i] !== targetCopy[i]) {
            x = thisCopy[i];
            y = targetCopy[i];
            break;
          }
        }
        if (x < y) return -1;
        if (y < x) return 1;
        return 0;
      };
      function bidirectionalIndexOf(buffer, val, byteOffset, encoding, dir) {
        if (buffer.length === 0) return -1;
        if (typeof byteOffset === "string") {
          encoding = byteOffset;
          byteOffset = 0;
        } else if (byteOffset > 2147483647) {
          byteOffset = 2147483647;
        } else if (byteOffset < -2147483648) {
          byteOffset = -2147483648;
        }
        byteOffset = +byteOffset;
        if (numberIsNaN(byteOffset)) {
          byteOffset = dir ? 0 : buffer.length - 1;
        }
        if (byteOffset < 0) byteOffset = buffer.length + byteOffset;
        if (byteOffset >= buffer.length) {
          if (dir) return -1;
          else byteOffset = buffer.length - 1;
        } else if (byteOffset < 0) {
          if (dir) byteOffset = 0;
          else return -1;
        }
        if (typeof val === "string") {
          val = Buffer3.from(val, encoding);
        }
        if (Buffer3.isBuffer(val)) {
          if (val.length === 0) {
            return -1;
          }
          return arrayIndexOf(buffer, val, byteOffset, encoding, dir);
        } else if (typeof val === "number") {
          val = val & 255;
          if (typeof Uint8Array.prototype.indexOf === "function") {
            if (dir) {
              return Uint8Array.prototype.indexOf.call(buffer, val, byteOffset);
            } else {
              return Uint8Array.prototype.lastIndexOf.call(buffer, val, byteOffset);
            }
          }
          return arrayIndexOf(buffer, [val], byteOffset, encoding, dir);
        }
        throw new TypeError("val must be string, number or Buffer");
      }
      function arrayIndexOf(arr, val, byteOffset, encoding, dir) {
        let indexSize = 1;
        let arrLength = arr.length;
        let valLength = val.length;
        if (encoding !== void 0) {
          encoding = String(encoding).toLowerCase();
          if (encoding === "ucs2" || encoding === "ucs-2" || encoding === "utf16le" || encoding === "utf-16le") {
            if (arr.length < 2 || val.length < 2) {
              return -1;
            }
            indexSize = 2;
            arrLength /= 2;
            valLength /= 2;
            byteOffset /= 2;
          }
        }
        function read(buf, i2) {
          if (indexSize === 1) {
            return buf[i2];
          } else {
            return buf.readUInt16BE(i2 * indexSize);
          }
        }
        let i;
        if (dir) {
          let foundIndex = -1;
          for (i = byteOffset; i < arrLength; i++) {
            if (read(arr, i) === read(val, foundIndex === -1 ? 0 : i - foundIndex)) {
              if (foundIndex === -1) foundIndex = i;
              if (i - foundIndex + 1 === valLength) return foundIndex * indexSize;
            } else {
              if (foundIndex !== -1) i -= i - foundIndex;
              foundIndex = -1;
            }
          }
        } else {
          if (byteOffset + valLength > arrLength) byteOffset = arrLength - valLength;
          for (i = byteOffset; i >= 0; i--) {
            let found = true;
            for (let j = 0; j < valLength; j++) {
              if (read(arr, i + j) !== read(val, j)) {
                found = false;
                break;
              }
            }
            if (found) return i;
          }
        }
        return -1;
      }
      Buffer3.prototype.includes = function includes(val, byteOffset, encoding) {
        return this.indexOf(val, byteOffset, encoding) !== -1;
      };
      Buffer3.prototype.indexOf = function indexOf(val, byteOffset, encoding) {
        return bidirectionalIndexOf(this, val, byteOffset, encoding, true);
      };
      Buffer3.prototype.lastIndexOf = function lastIndexOf(val, byteOffset, encoding) {
        return bidirectionalIndexOf(this, val, byteOffset, encoding, false);
      };
      function hexWrite(buf, string, offset, length) {
        offset = Number(offset) || 0;
        const remaining = buf.length - offset;
        if (!length) {
          length = remaining;
        } else {
          length = Number(length);
          if (length > remaining) {
            length = remaining;
          }
        }
        const strLen = string.length;
        if (length > strLen / 2) {
          length = strLen / 2;
        }
        let i;
        for (i = 0; i < length; ++i) {
          const parsed = parseInt(string.substr(i * 2, 2), 16);
          if (numberIsNaN(parsed)) return i;
          buf[offset + i] = parsed;
        }
        return i;
      }
      function utf8Write(buf, string, offset, length) {
        return blitBuffer(utf8ToBytes(string, buf.length - offset), buf, offset, length);
      }
      function asciiWrite(buf, string, offset, length) {
        return blitBuffer(asciiToBytes(string), buf, offset, length);
      }
      function base64Write(buf, string, offset, length) {
        return blitBuffer(base64ToBytes(string), buf, offset, length);
      }
      function ucs2Write(buf, string, offset, length) {
        return blitBuffer(utf16leToBytes(string, buf.length - offset), buf, offset, length);
      }
      Buffer3.prototype.write = function write(string, offset, length, encoding) {
        if (offset === void 0) {
          encoding = "utf8";
          length = this.length;
          offset = 0;
        } else if (length === void 0 && typeof offset === "string") {
          encoding = offset;
          length = this.length;
          offset = 0;
        } else if (isFinite(offset)) {
          offset = offset >>> 0;
          if (isFinite(length)) {
            length = length >>> 0;
            if (encoding === void 0) encoding = "utf8";
          } else {
            encoding = length;
            length = void 0;
          }
        } else {
          throw new Error(
            "Buffer.write(string, encoding, offset[, length]) is no longer supported"
          );
        }
        const remaining = this.length - offset;
        if (length === void 0 || length > remaining) length = remaining;
        if (string.length > 0 && (length < 0 || offset < 0) || offset > this.length) {
          throw new RangeError("Attempt to write outside buffer bounds");
        }
        if (!encoding) encoding = "utf8";
        let loweredCase = false;
        for (; ; ) {
          switch (encoding) {
            case "hex":
              return hexWrite(this, string, offset, length);
            case "utf8":
            case "utf-8":
              return utf8Write(this, string, offset, length);
            case "ascii":
            case "latin1":
            case "binary":
              return asciiWrite(this, string, offset, length);
            case "base64":
              return base64Write(this, string, offset, length);
            case "ucs2":
            case "ucs-2":
            case "utf16le":
            case "utf-16le":
              return ucs2Write(this, string, offset, length);
            default:
              if (loweredCase) throw new TypeError("Unknown encoding: " + encoding);
              encoding = ("" + encoding).toLowerCase();
              loweredCase = true;
          }
        }
      };
      Buffer3.prototype.toJSON = function toJSON() {
        return {
          type: "Buffer",
          data: Array.prototype.slice.call(this._arr || this, 0)
        };
      };
      function base64Slice(buf, start, end) {
        if (start === 0 && end === buf.length) {
          return base64.fromByteArray(buf);
        } else {
          return base64.fromByteArray(buf.slice(start, end));
        }
      }
      function utf8Slice(buf, start, end) {
        end = Math.min(buf.length, end);
        const res = [];
        let i = start;
        while (i < end) {
          const firstByte = buf[i];
          let codePoint = null;
          let bytesPerSequence = firstByte > 239 ? 4 : firstByte > 223 ? 3 : firstByte > 191 ? 2 : 1;
          if (i + bytesPerSequence <= end) {
            let secondByte, thirdByte, fourthByte, tempCodePoint;
            switch (bytesPerSequence) {
              case 1:
                if (firstByte < 128) {
                  codePoint = firstByte;
                }
                break;
              case 2:
                secondByte = buf[i + 1];
                if ((secondByte & 192) === 128) {
                  tempCodePoint = (firstByte & 31) << 6 | secondByte & 63;
                  if (tempCodePoint > 127) {
                    codePoint = tempCodePoint;
                  }
                }
                break;
              case 3:
                secondByte = buf[i + 1];
                thirdByte = buf[i + 2];
                if ((secondByte & 192) === 128 && (thirdByte & 192) === 128) {
                  tempCodePoint = (firstByte & 15) << 12 | (secondByte & 63) << 6 | thirdByte & 63;
                  if (tempCodePoint > 2047 && (tempCodePoint < 55296 || tempCodePoint > 57343)) {
                    codePoint = tempCodePoint;
                  }
                }
                break;
              case 4:
                secondByte = buf[i + 1];
                thirdByte = buf[i + 2];
                fourthByte = buf[i + 3];
                if ((secondByte & 192) === 128 && (thirdByte & 192) === 128 && (fourthByte & 192) === 128) {
                  tempCodePoint = (firstByte & 15) << 18 | (secondByte & 63) << 12 | (thirdByte & 63) << 6 | fourthByte & 63;
                  if (tempCodePoint > 65535 && tempCodePoint < 1114112) {
                    codePoint = tempCodePoint;
                  }
                }
            }
          }
          if (codePoint === null) {
            codePoint = 65533;
            bytesPerSequence = 1;
          } else if (codePoint > 65535) {
            codePoint -= 65536;
            res.push(codePoint >>> 10 & 1023 | 55296);
            codePoint = 56320 | codePoint & 1023;
          }
          res.push(codePoint);
          i += bytesPerSequence;
        }
        return decodeCodePointsArray(res);
      }
      var MAX_ARGUMENTS_LENGTH = 4096;
      function decodeCodePointsArray(codePoints) {
        const len = codePoints.length;
        if (len <= MAX_ARGUMENTS_LENGTH) {
          return String.fromCharCode.apply(String, codePoints);
        }
        let res = "";
        let i = 0;
        while (i < len) {
          res += String.fromCharCode.apply(
            String,
            codePoints.slice(i, i += MAX_ARGUMENTS_LENGTH)
          );
        }
        return res;
      }
      function asciiSlice(buf, start, end) {
        let ret = "";
        end = Math.min(buf.length, end);
        for (let i = start; i < end; ++i) {
          ret += String.fromCharCode(buf[i] & 127);
        }
        return ret;
      }
      function latin1Slice(buf, start, end) {
        let ret = "";
        end = Math.min(buf.length, end);
        for (let i = start; i < end; ++i) {
          ret += String.fromCharCode(buf[i]);
        }
        return ret;
      }
      function hexSlice(buf, start, end) {
        const len = buf.length;
        if (!start || start < 0) start = 0;
        if (!end || end < 0 || end > len) end = len;
        let out = "";
        for (let i = start; i < end; ++i) {
          out += hexSliceLookupTable[buf[i]];
        }
        return out;
      }
      function utf16leSlice(buf, start, end) {
        const bytes = buf.slice(start, end);
        let res = "";
        for (let i = 0; i < bytes.length - 1; i += 2) {
          res += String.fromCharCode(bytes[i] + bytes[i + 1] * 256);
        }
        return res;
      }
      Buffer3.prototype.slice = function slice(start, end) {
        const len = this.length;
        start = ~~start;
        end = end === void 0 ? len : ~~end;
        if (start < 0) {
          start += len;
          if (start < 0) start = 0;
        } else if (start > len) {
          start = len;
        }
        if (end < 0) {
          end += len;
          if (end < 0) end = 0;
        } else if (end > len) {
          end = len;
        }
        if (end < start) end = start;
        const newBuf = this.subarray(start, end);
        Object.setPrototypeOf(newBuf, Buffer3.prototype);
        return newBuf;
      };
      function checkOffset(offset, ext, length) {
        if (offset % 1 !== 0 || offset < 0) throw new RangeError("offset is not uint");
        if (offset + ext > length) throw new RangeError("Trying to access beyond buffer length");
      }
      Buffer3.prototype.readUintLE = Buffer3.prototype.readUIntLE = function readUIntLE(offset, byteLength2, noAssert) {
        offset = offset >>> 0;
        byteLength2 = byteLength2 >>> 0;
        if (!noAssert) checkOffset(offset, byteLength2, this.length);
        let val = this[offset];
        let mul = 1;
        let i = 0;
        while (++i < byteLength2 && (mul *= 256)) {
          val += this[offset + i] * mul;
        }
        return val;
      };
      Buffer3.prototype.readUintBE = Buffer3.prototype.readUIntBE = function readUIntBE(offset, byteLength2, noAssert) {
        offset = offset >>> 0;
        byteLength2 = byteLength2 >>> 0;
        if (!noAssert) {
          checkOffset(offset, byteLength2, this.length);
        }
        let val = this[offset + --byteLength2];
        let mul = 1;
        while (byteLength2 > 0 && (mul *= 256)) {
          val += this[offset + --byteLength2] * mul;
        }
        return val;
      };
      Buffer3.prototype.readUint8 = Buffer3.prototype.readUInt8 = function readUInt8(offset, noAssert) {
        offset = offset >>> 0;
        if (!noAssert) checkOffset(offset, 1, this.length);
        return this[offset];
      };
      Buffer3.prototype.readUint16LE = Buffer3.prototype.readUInt16LE = function readUInt16LE(offset, noAssert) {
        offset = offset >>> 0;
        if (!noAssert) checkOffset(offset, 2, this.length);
        return this[offset] | this[offset + 1] << 8;
      };
      Buffer3.prototype.readUint16BE = Buffer3.prototype.readUInt16BE = function readUInt16BE(offset, noAssert) {
        offset = offset >>> 0;
        if (!noAssert) checkOffset(offset, 2, this.length);
        return this[offset] << 8 | this[offset + 1];
      };
      Buffer3.prototype.readUint32LE = Buffer3.prototype.readUInt32LE = function readUInt32LE(offset, noAssert) {
        offset = offset >>> 0;
        if (!noAssert) checkOffset(offset, 4, this.length);
        return (this[offset] | this[offset + 1] << 8 | this[offset + 2] << 16) + this[offset + 3] * 16777216;
      };
      Buffer3.prototype.readUint32BE = Buffer3.prototype.readUInt32BE = function readUInt32BE(offset, noAssert) {
        offset = offset >>> 0;
        if (!noAssert) checkOffset(offset, 4, this.length);
        return this[offset] * 16777216 + (this[offset + 1] << 16 | this[offset + 2] << 8 | this[offset + 3]);
      };
      Buffer3.prototype.readBigUInt64LE = defineBigIntMethod(function readBigUInt64LE(offset) {
        offset = offset >>> 0;
        validateNumber(offset, "offset");
        const first = this[offset];
        const last = this[offset + 7];
        if (first === void 0 || last === void 0) {
          boundsError(offset, this.length - 8);
        }
        const lo = first + this[++offset] * 2 ** 8 + this[++offset] * 2 ** 16 + this[++offset] * 2 ** 24;
        const hi = this[++offset] + this[++offset] * 2 ** 8 + this[++offset] * 2 ** 16 + last * 2 ** 24;
        return BigInt(lo) + (BigInt(hi) << BigInt(32));
      });
      Buffer3.prototype.readBigUInt64BE = defineBigIntMethod(function readBigUInt64BE(offset) {
        offset = offset >>> 0;
        validateNumber(offset, "offset");
        const first = this[offset];
        const last = this[offset + 7];
        if (first === void 0 || last === void 0) {
          boundsError(offset, this.length - 8);
        }
        const hi = first * 2 ** 24 + this[++offset] * 2 ** 16 + this[++offset] * 2 ** 8 + this[++offset];
        const lo = this[++offset] * 2 ** 24 + this[++offset] * 2 ** 16 + this[++offset] * 2 ** 8 + last;
        return (BigInt(hi) << BigInt(32)) + BigInt(lo);
      });
      Buffer3.prototype.readIntLE = function readIntLE(offset, byteLength2, noAssert) {
        offset = offset >>> 0;
        byteLength2 = byteLength2 >>> 0;
        if (!noAssert) checkOffset(offset, byteLength2, this.length);
        let val = this[offset];
        let mul = 1;
        let i = 0;
        while (++i < byteLength2 && (mul *= 256)) {
          val += this[offset + i] * mul;
        }
        mul *= 128;
        if (val >= mul) val -= Math.pow(2, 8 * byteLength2);
        return val;
      };
      Buffer3.prototype.readIntBE = function readIntBE(offset, byteLength2, noAssert) {
        offset = offset >>> 0;
        byteLength2 = byteLength2 >>> 0;
        if (!noAssert) checkOffset(offset, byteLength2, this.length);
        let i = byteLength2;
        let mul = 1;
        let val = this[offset + --i];
        while (i > 0 && (mul *= 256)) {
          val += this[offset + --i] * mul;
        }
        mul *= 128;
        if (val >= mul) val -= Math.pow(2, 8 * byteLength2);
        return val;
      };
      Buffer3.prototype.readInt8 = function readInt8(offset, noAssert) {
        offset = offset >>> 0;
        if (!noAssert) checkOffset(offset, 1, this.length);
        if (!(this[offset] & 128)) return this[offset];
        return (255 - this[offset] + 1) * -1;
      };
      Buffer3.prototype.readInt16LE = function readInt16LE(offset, noAssert) {
        offset = offset >>> 0;
        if (!noAssert) checkOffset(offset, 2, this.length);
        const val = this[offset] | this[offset + 1] << 8;
        return val & 32768 ? val | 4294901760 : val;
      };
      Buffer3.prototype.readInt16BE = function readInt16BE(offset, noAssert) {
        offset = offset >>> 0;
        if (!noAssert) checkOffset(offset, 2, this.length);
        const val = this[offset + 1] | this[offset] << 8;
        return val & 32768 ? val | 4294901760 : val;
      };
      Buffer3.prototype.readInt32LE = function readInt32LE(offset, noAssert) {
        offset = offset >>> 0;
        if (!noAssert) checkOffset(offset, 4, this.length);
        return this[offset] | this[offset + 1] << 8 | this[offset + 2] << 16 | this[offset + 3] << 24;
      };
      Buffer3.prototype.readInt32BE = function readInt32BE(offset, noAssert) {
        offset = offset >>> 0;
        if (!noAssert) checkOffset(offset, 4, this.length);
        return this[offset] << 24 | this[offset + 1] << 16 | this[offset + 2] << 8 | this[offset + 3];
      };
      Buffer3.prototype.readBigInt64LE = defineBigIntMethod(function readBigInt64LE(offset) {
        offset = offset >>> 0;
        validateNumber(offset, "offset");
        const first = this[offset];
        const last = this[offset + 7];
        if (first === void 0 || last === void 0) {
          boundsError(offset, this.length - 8);
        }
        const val = this[offset + 4] + this[offset + 5] * 2 ** 8 + this[offset + 6] * 2 ** 16 + (last << 24);
        return (BigInt(val) << BigInt(32)) + BigInt(first + this[++offset] * 2 ** 8 + this[++offset] * 2 ** 16 + this[++offset] * 2 ** 24);
      });
      Buffer3.prototype.readBigInt64BE = defineBigIntMethod(function readBigInt64BE(offset) {
        offset = offset >>> 0;
        validateNumber(offset, "offset");
        const first = this[offset];
        const last = this[offset + 7];
        if (first === void 0 || last === void 0) {
          boundsError(offset, this.length - 8);
        }
        const val = (first << 24) + // Overflow
        this[++offset] * 2 ** 16 + this[++offset] * 2 ** 8 + this[++offset];
        return (BigInt(val) << BigInt(32)) + BigInt(this[++offset] * 2 ** 24 + this[++offset] * 2 ** 16 + this[++offset] * 2 ** 8 + last);
      });
      Buffer3.prototype.readFloatLE = function readFloatLE(offset, noAssert) {
        offset = offset >>> 0;
        if (!noAssert) checkOffset(offset, 4, this.length);
        return ieee754.read(this, offset, true, 23, 4);
      };
      Buffer3.prototype.readFloatBE = function readFloatBE(offset, noAssert) {
        offset = offset >>> 0;
        if (!noAssert) checkOffset(offset, 4, this.length);
        return ieee754.read(this, offset, false, 23, 4);
      };
      Buffer3.prototype.readDoubleLE = function readDoubleLE(offset, noAssert) {
        offset = offset >>> 0;
        if (!noAssert) checkOffset(offset, 8, this.length);
        return ieee754.read(this, offset, true, 52, 8);
      };
      Buffer3.prototype.readDoubleBE = function readDoubleBE(offset, noAssert) {
        offset = offset >>> 0;
        if (!noAssert) checkOffset(offset, 8, this.length);
        return ieee754.read(this, offset, false, 52, 8);
      };
      function checkInt(buf, value, offset, ext, max, min) {
        if (!Buffer3.isBuffer(buf)) throw new TypeError('"buffer" argument must be a Buffer instance');
        if (value > max || value < min) throw new RangeError('"value" argument is out of bounds');
        if (offset + ext > buf.length) throw new RangeError("Index out of range");
      }
      Buffer3.prototype.writeUintLE = Buffer3.prototype.writeUIntLE = function writeUIntLE(value, offset, byteLength2, noAssert) {
        value = +value;
        offset = offset >>> 0;
        byteLength2 = byteLength2 >>> 0;
        if (!noAssert) {
          const maxBytes = Math.pow(2, 8 * byteLength2) - 1;
          checkInt(this, value, offset, byteLength2, maxBytes, 0);
        }
        let mul = 1;
        let i = 0;
        this[offset] = value & 255;
        while (++i < byteLength2 && (mul *= 256)) {
          this[offset + i] = value / mul & 255;
        }
        return offset + byteLength2;
      };
      Buffer3.prototype.writeUintBE = Buffer3.prototype.writeUIntBE = function writeUIntBE(value, offset, byteLength2, noAssert) {
        value = +value;
        offset = offset >>> 0;
        byteLength2 = byteLength2 >>> 0;
        if (!noAssert) {
          const maxBytes = Math.pow(2, 8 * byteLength2) - 1;
          checkInt(this, value, offset, byteLength2, maxBytes, 0);
        }
        let i = byteLength2 - 1;
        let mul = 1;
        this[offset + i] = value & 255;
        while (--i >= 0 && (mul *= 256)) {
          this[offset + i] = value / mul & 255;
        }
        return offset + byteLength2;
      };
      Buffer3.prototype.writeUint8 = Buffer3.prototype.writeUInt8 = function writeUInt8(value, offset, noAssert) {
        value = +value;
        offset = offset >>> 0;
        if (!noAssert) checkInt(this, value, offset, 1, 255, 0);
        this[offset] = value & 255;
        return offset + 1;
      };
      Buffer3.prototype.writeUint16LE = Buffer3.prototype.writeUInt16LE = function writeUInt16LE(value, offset, noAssert) {
        value = +value;
        offset = offset >>> 0;
        if (!noAssert) checkInt(this, value, offset, 2, 65535, 0);
        this[offset] = value & 255;
        this[offset + 1] = value >>> 8;
        return offset + 2;
      };
      Buffer3.prototype.writeUint16BE = Buffer3.prototype.writeUInt16BE = function writeUInt16BE(value, offset, noAssert) {
        value = +value;
        offset = offset >>> 0;
        if (!noAssert) checkInt(this, value, offset, 2, 65535, 0);
        this[offset] = value >>> 8;
        this[offset + 1] = value & 255;
        return offset + 2;
      };
      Buffer3.prototype.writeUint32LE = Buffer3.prototype.writeUInt32LE = function writeUInt32LE(value, offset, noAssert) {
        value = +value;
        offset = offset >>> 0;
        if (!noAssert) checkInt(this, value, offset, 4, 4294967295, 0);
        this[offset + 3] = value >>> 24;
        this[offset + 2] = value >>> 16;
        this[offset + 1] = value >>> 8;
        this[offset] = value & 255;
        return offset + 4;
      };
      Buffer3.prototype.writeUint32BE = Buffer3.prototype.writeUInt32BE = function writeUInt32BE(value, offset, noAssert) {
        value = +value;
        offset = offset >>> 0;
        if (!noAssert) checkInt(this, value, offset, 4, 4294967295, 0);
        this[offset] = value >>> 24;
        this[offset + 1] = value >>> 16;
        this[offset + 2] = value >>> 8;
        this[offset + 3] = value & 255;
        return offset + 4;
      };
      function wrtBigUInt64LE(buf, value, offset, min, max) {
        checkIntBI(value, min, max, buf, offset, 7);
        let lo = Number(value & BigInt(4294967295));
        buf[offset++] = lo;
        lo = lo >> 8;
        buf[offset++] = lo;
        lo = lo >> 8;
        buf[offset++] = lo;
        lo = lo >> 8;
        buf[offset++] = lo;
        let hi = Number(value >> BigInt(32) & BigInt(4294967295));
        buf[offset++] = hi;
        hi = hi >> 8;
        buf[offset++] = hi;
        hi = hi >> 8;
        buf[offset++] = hi;
        hi = hi >> 8;
        buf[offset++] = hi;
        return offset;
      }
      function wrtBigUInt64BE(buf, value, offset, min, max) {
        checkIntBI(value, min, max, buf, offset, 7);
        let lo = Number(value & BigInt(4294967295));
        buf[offset + 7] = lo;
        lo = lo >> 8;
        buf[offset + 6] = lo;
        lo = lo >> 8;
        buf[offset + 5] = lo;
        lo = lo >> 8;
        buf[offset + 4] = lo;
        let hi = Number(value >> BigInt(32) & BigInt(4294967295));
        buf[offset + 3] = hi;
        hi = hi >> 8;
        buf[offset + 2] = hi;
        hi = hi >> 8;
        buf[offset + 1] = hi;
        hi = hi >> 8;
        buf[offset] = hi;
        return offset + 8;
      }
      Buffer3.prototype.writeBigUInt64LE = defineBigIntMethod(function writeBigUInt64LE(value, offset = 0) {
        return wrtBigUInt64LE(this, value, offset, BigInt(0), BigInt("0xffffffffffffffff"));
      });
      Buffer3.prototype.writeBigUInt64BE = defineBigIntMethod(function writeBigUInt64BE(value, offset = 0) {
        return wrtBigUInt64BE(this, value, offset, BigInt(0), BigInt("0xffffffffffffffff"));
      });
      Buffer3.prototype.writeIntLE = function writeIntLE(value, offset, byteLength2, noAssert) {
        value = +value;
        offset = offset >>> 0;
        if (!noAssert) {
          const limit = Math.pow(2, 8 * byteLength2 - 1);
          checkInt(this, value, offset, byteLength2, limit - 1, -limit);
        }
        let i = 0;
        let mul = 1;
        let sub = 0;
        this[offset] = value & 255;
        while (++i < byteLength2 && (mul *= 256)) {
          if (value < 0 && sub === 0 && this[offset + i - 1] !== 0) {
            sub = 1;
          }
          this[offset + i] = (value / mul >> 0) - sub & 255;
        }
        return offset + byteLength2;
      };
      Buffer3.prototype.writeIntBE = function writeIntBE(value, offset, byteLength2, noAssert) {
        value = +value;
        offset = offset >>> 0;
        if (!noAssert) {
          const limit = Math.pow(2, 8 * byteLength2 - 1);
          checkInt(this, value, offset, byteLength2, limit - 1, -limit);
        }
        let i = byteLength2 - 1;
        let mul = 1;
        let sub = 0;
        this[offset + i] = value & 255;
        while (--i >= 0 && (mul *= 256)) {
          if (value < 0 && sub === 0 && this[offset + i + 1] !== 0) {
            sub = 1;
          }
          this[offset + i] = (value / mul >> 0) - sub & 255;
        }
        return offset + byteLength2;
      };
      Buffer3.prototype.writeInt8 = function writeInt8(value, offset, noAssert) {
        value = +value;
        offset = offset >>> 0;
        if (!noAssert) checkInt(this, value, offset, 1, 127, -128);
        if (value < 0) value = 255 + value + 1;
        this[offset] = value & 255;
        return offset + 1;
      };
      Buffer3.prototype.writeInt16LE = function writeInt16LE(value, offset, noAssert) {
        value = +value;
        offset = offset >>> 0;
        if (!noAssert) checkInt(this, value, offset, 2, 32767, -32768);
        this[offset] = value & 255;
        this[offset + 1] = value >>> 8;
        return offset + 2;
      };
      Buffer3.prototype.writeInt16BE = function writeInt16BE(value, offset, noAssert) {
        value = +value;
        offset = offset >>> 0;
        if (!noAssert) checkInt(this, value, offset, 2, 32767, -32768);
        this[offset] = value >>> 8;
        this[offset + 1] = value & 255;
        return offset + 2;
      };
      Buffer3.prototype.writeInt32LE = function writeInt32LE(value, offset, noAssert) {
        value = +value;
        offset = offset >>> 0;
        if (!noAssert) checkInt(this, value, offset, 4, 2147483647, -2147483648);
        this[offset] = value & 255;
        this[offset + 1] = value >>> 8;
        this[offset + 2] = value >>> 16;
        this[offset + 3] = value >>> 24;
        return offset + 4;
      };
      Buffer3.prototype.writeInt32BE = function writeInt32BE(value, offset, noAssert) {
        value = +value;
        offset = offset >>> 0;
        if (!noAssert) checkInt(this, value, offset, 4, 2147483647, -2147483648);
        if (value < 0) value = 4294967295 + value + 1;
        this[offset] = value >>> 24;
        this[offset + 1] = value >>> 16;
        this[offset + 2] = value >>> 8;
        this[offset + 3] = value & 255;
        return offset + 4;
      };
      Buffer3.prototype.writeBigInt64LE = defineBigIntMethod(function writeBigInt64LE(value, offset = 0) {
        return wrtBigUInt64LE(this, value, offset, -BigInt("0x8000000000000000"), BigInt("0x7fffffffffffffff"));
      });
      Buffer3.prototype.writeBigInt64BE = defineBigIntMethod(function writeBigInt64BE(value, offset = 0) {
        return wrtBigUInt64BE(this, value, offset, -BigInt("0x8000000000000000"), BigInt("0x7fffffffffffffff"));
      });
      function checkIEEE754(buf, value, offset, ext, max, min) {
        if (offset + ext > buf.length) throw new RangeError("Index out of range");
        if (offset < 0) throw new RangeError("Index out of range");
      }
      function writeFloat(buf, value, offset, littleEndian, noAssert) {
        value = +value;
        offset = offset >>> 0;
        if (!noAssert) {
          checkIEEE754(buf, value, offset, 4, 34028234663852886e22, -34028234663852886e22);
        }
        ieee754.write(buf, value, offset, littleEndian, 23, 4);
        return offset + 4;
      }
      Buffer3.prototype.writeFloatLE = function writeFloatLE(value, offset, noAssert) {
        return writeFloat(this, value, offset, true, noAssert);
      };
      Buffer3.prototype.writeFloatBE = function writeFloatBE(value, offset, noAssert) {
        return writeFloat(this, value, offset, false, noAssert);
      };
      function writeDouble(buf, value, offset, littleEndian, noAssert) {
        value = +value;
        offset = offset >>> 0;
        if (!noAssert) {
          checkIEEE754(buf, value, offset, 8, 17976931348623157e292, -17976931348623157e292);
        }
        ieee754.write(buf, value, offset, littleEndian, 52, 8);
        return offset + 8;
      }
      Buffer3.prototype.writeDoubleLE = function writeDoubleLE(value, offset, noAssert) {
        return writeDouble(this, value, offset, true, noAssert);
      };
      Buffer3.prototype.writeDoubleBE = function writeDoubleBE(value, offset, noAssert) {
        return writeDouble(this, value, offset, false, noAssert);
      };
      Buffer3.prototype.copy = function copy(target, targetStart, start, end) {
        if (!Buffer3.isBuffer(target)) throw new TypeError("argument should be a Buffer");
        if (!start) start = 0;
        if (!end && end !== 0) end = this.length;
        if (targetStart >= target.length) targetStart = target.length;
        if (!targetStart) targetStart = 0;
        if (end > 0 && end < start) end = start;
        if (end === start) return 0;
        if (target.length === 0 || this.length === 0) return 0;
        if (targetStart < 0) {
          throw new RangeError("targetStart out of bounds");
        }
        if (start < 0 || start >= this.length) throw new RangeError("Index out of range");
        if (end < 0) throw new RangeError("sourceEnd out of bounds");
        if (end > this.length) end = this.length;
        if (target.length - targetStart < end - start) {
          end = target.length - targetStart + start;
        }
        const len = end - start;
        if (this === target && typeof Uint8Array.prototype.copyWithin === "function") {
          this.copyWithin(targetStart, start, end);
        } else {
          Uint8Array.prototype.set.call(
            target,
            this.subarray(start, end),
            targetStart
          );
        }
        return len;
      };
      Buffer3.prototype.fill = function fill(val, start, end, encoding) {
        if (typeof val === "string") {
          if (typeof start === "string") {
            encoding = start;
            start = 0;
            end = this.length;
          } else if (typeof end === "string") {
            encoding = end;
            end = this.length;
          }
          if (encoding !== void 0 && typeof encoding !== "string") {
            throw new TypeError("encoding must be a string");
          }
          if (typeof encoding === "string" && !Buffer3.isEncoding(encoding)) {
            throw new TypeError("Unknown encoding: " + encoding);
          }
          if (val.length === 1) {
            const code = val.charCodeAt(0);
            if (encoding === "utf8" && code < 128 || encoding === "latin1") {
              val = code;
            }
          }
        } else if (typeof val === "number") {
          val = val & 255;
        } else if (typeof val === "boolean") {
          val = Number(val);
        }
        if (start < 0 || this.length < start || this.length < end) {
          throw new RangeError("Out of range index");
        }
        if (end <= start) {
          return this;
        }
        start = start >>> 0;
        end = end === void 0 ? this.length : end >>> 0;
        if (!val) val = 0;
        let i;
        if (typeof val === "number") {
          for (i = start; i < end; ++i) {
            this[i] = val;
          }
        } else {
          const bytes = Buffer3.isBuffer(val) ? val : Buffer3.from(val, encoding);
          const len = bytes.length;
          if (len === 0) {
            throw new TypeError('The value "' + val + '" is invalid for argument "value"');
          }
          for (i = 0; i < end - start; ++i) {
            this[i + start] = bytes[i % len];
          }
        }
        return this;
      };
      var errors = {};
      function E(sym, getMessage, Base) {
        errors[sym] = class NodeError extends Base {
          constructor() {
            super();
            Object.defineProperty(this, "message", {
              value: getMessage.apply(this, arguments),
              writable: true,
              configurable: true
            });
            this.name = `${this.name} [${sym}]`;
            this.stack;
            delete this.name;
          }
          get code() {
            return sym;
          }
          set code(value) {
            Object.defineProperty(this, "code", {
              configurable: true,
              enumerable: true,
              value,
              writable: true
            });
          }
          toString() {
            return `${this.name} [${sym}]: ${this.message}`;
          }
        };
      }
      E(
        "ERR_BUFFER_OUT_OF_BOUNDS",
        function(name) {
          if (name) {
            return `${name} is outside of buffer bounds`;
          }
          return "Attempt to access memory outside buffer bounds";
        },
        RangeError
      );
      E(
        "ERR_INVALID_ARG_TYPE",
        function(name, actual) {
          return `The "${name}" argument must be of type number. Received type ${typeof actual}`;
        },
        TypeError
      );
      E(
        "ERR_OUT_OF_RANGE",
        function(str, range, input) {
          let msg = `The value of "${str}" is out of range.`;
          let received = input;
          if (Number.isInteger(input) && Math.abs(input) > 2 ** 32) {
            received = addNumericalSeparator(String(input));
          } else if (typeof input === "bigint") {
            received = String(input);
            if (input > BigInt(2) ** BigInt(32) || input < -(BigInt(2) ** BigInt(32))) {
              received = addNumericalSeparator(received);
            }
            received += "n";
          }
          msg += ` It must be ${range}. Received ${received}`;
          return msg;
        },
        RangeError
      );
      function addNumericalSeparator(val) {
        let res = "";
        let i = val.length;
        const start = val[0] === "-" ? 1 : 0;
        for (; i >= start + 4; i -= 3) {
          res = `_${val.slice(i - 3, i)}${res}`;
        }
        return `${val.slice(0, i)}${res}`;
      }
      function checkBounds(buf, offset, byteLength2) {
        validateNumber(offset, "offset");
        if (buf[offset] === void 0 || buf[offset + byteLength2] === void 0) {
          boundsError(offset, buf.length - (byteLength2 + 1));
        }
      }
      function checkIntBI(value, min, max, buf, offset, byteLength2) {
        if (value > max || value < min) {
          const n = typeof min === "bigint" ? "n" : "";
          let range;
          if (byteLength2 > 3) {
            if (min === 0 || min === BigInt(0)) {
              range = `>= 0${n} and < 2${n} ** ${(byteLength2 + 1) * 8}${n}`;
            } else {
              range = `>= -(2${n} ** ${(byteLength2 + 1) * 8 - 1}${n}) and < 2 ** ${(byteLength2 + 1) * 8 - 1}${n}`;
            }
          } else {
            range = `>= ${min}${n} and <= ${max}${n}`;
          }
          throw new errors.ERR_OUT_OF_RANGE("value", range, value);
        }
        checkBounds(buf, offset, byteLength2);
      }
      function validateNumber(value, name) {
        if (typeof value !== "number") {
          throw new errors.ERR_INVALID_ARG_TYPE(name, "number", value);
        }
      }
      function boundsError(value, length, type) {
        if (Math.floor(value) !== value) {
          validateNumber(value, type);
          throw new errors.ERR_OUT_OF_RANGE(type || "offset", "an integer", value);
        }
        if (length < 0) {
          throw new errors.ERR_BUFFER_OUT_OF_BOUNDS();
        }
        throw new errors.ERR_OUT_OF_RANGE(
          type || "offset",
          `>= ${type ? 1 : 0} and <= ${length}`,
          value
        );
      }
      var INVALID_BASE64_RE = /[^+/0-9A-Za-z-_]/g;
      function base64clean(str) {
        str = str.split("=")[0];
        str = str.trim().replace(INVALID_BASE64_RE, "");
        if (str.length < 2) return "";
        while (str.length % 4 !== 0) {
          str = str + "=";
        }
        return str;
      }
      function utf8ToBytes(string, units) {
        units = units || Infinity;
        let codePoint;
        const length = string.length;
        let leadSurrogate = null;
        const bytes = [];
        for (let i = 0; i < length; ++i) {
          codePoint = string.charCodeAt(i);
          if (codePoint > 55295 && codePoint < 57344) {
            if (!leadSurrogate) {
              if (codePoint > 56319) {
                if ((units -= 3) > -1) bytes.push(239, 191, 189);
                continue;
              } else if (i + 1 === length) {
                if ((units -= 3) > -1) bytes.push(239, 191, 189);
                continue;
              }
              leadSurrogate = codePoint;
              continue;
            }
            if (codePoint < 56320) {
              if ((units -= 3) > -1) bytes.push(239, 191, 189);
              leadSurrogate = codePoint;
              continue;
            }
            codePoint = (leadSurrogate - 55296 << 10 | codePoint - 56320) + 65536;
          } else if (leadSurrogate) {
            if ((units -= 3) > -1) bytes.push(239, 191, 189);
          }
          leadSurrogate = null;
          if (codePoint < 128) {
            if ((units -= 1) < 0) break;
            bytes.push(codePoint);
          } else if (codePoint < 2048) {
            if ((units -= 2) < 0) break;
            bytes.push(
              codePoint >> 6 | 192,
              codePoint & 63 | 128
            );
          } else if (codePoint < 65536) {
            if ((units -= 3) < 0) break;
            bytes.push(
              codePoint >> 12 | 224,
              codePoint >> 6 & 63 | 128,
              codePoint & 63 | 128
            );
          } else if (codePoint < 1114112) {
            if ((units -= 4) < 0) break;
            bytes.push(
              codePoint >> 18 | 240,
              codePoint >> 12 & 63 | 128,
              codePoint >> 6 & 63 | 128,
              codePoint & 63 | 128
            );
          } else {
            throw new Error("Invalid code point");
          }
        }
        return bytes;
      }
      function asciiToBytes(str) {
        const byteArray = [];
        for (let i = 0; i < str.length; ++i) {
          byteArray.push(str.charCodeAt(i) & 255);
        }
        return byteArray;
      }
      function utf16leToBytes(str, units) {
        let c, hi, lo;
        const byteArray = [];
        for (let i = 0; i < str.length; ++i) {
          if ((units -= 2) < 0) break;
          c = str.charCodeAt(i);
          hi = c >> 8;
          lo = c % 256;
          byteArray.push(lo);
          byteArray.push(hi);
        }
        return byteArray;
      }
      function base64ToBytes(str) {
        return base64.toByteArray(base64clean(str));
      }
      function blitBuffer(src, dst, offset, length) {
        let i;
        for (i = 0; i < length; ++i) {
          if (i + offset >= dst.length || i >= src.length) break;
          dst[i + offset] = src[i];
        }
        return i;
      }
      function isInstance(obj, type) {
        return obj instanceof type || obj != null && obj.constructor != null && obj.constructor.name != null && obj.constructor.name === type.name;
      }
      function numberIsNaN(obj) {
        return obj !== obj;
      }
      var hexSliceLookupTable = (function() {
        const alphabet = "0123456789abcdef";
        const table = new Array(256);
        for (let i = 0; i < 16; ++i) {
          const i16 = i * 16;
          for (let j = 0; j < 16; ++j) {
            table[i16 + j] = alphabet[i] + alphabet[j];
          }
        }
        return table;
      })();
      function defineBigIntMethod(fn) {
        return typeof BigInt === "undefined" ? BufferBigIntNotDefined : fn;
      }
      function BufferBigIntNotDefined() {
        throw new Error("BigInt not supported");
      }
    }
  });

  // extension/shim/buffer-global.js
  var import_buffer, Buffer2;
  var init_buffer_global = __esm({
    "extension/shim/buffer-global.js"() {
      import_buffer = __toESM(require_buffer());
      Buffer2 = import_buffer.Buffer;
    }
  });

  // extension/shim/net.js
  var require_net = __commonJS({
    "extension/shim/net.js"(exports, module) {
      "use strict";
      init_buffer_global();
      init_process_global();
      var FORBIDDEN = /* @__PURE__ */ new Set([
        "cookie",
        "origin",
        "referer",
        "host",
        "content-length",
        "user-agent",
        "connection",
        "accept-encoding",
        "expect",
        "te",
        "trailer",
        "transfer-encoding",
        "upgrade",
        "proxy-authorization",
        "proxy-authenticate"
      ]);
      function sanitizeHeaders(src) {
        const out = {};
        for (const [k, v] of Object.entries(src || {})) {
          if (FORBIDDEN.has(String(k).toLowerCase())) continue;
          if (v === void 0 || v === null) continue;
          out[k] = String(v);
        }
        return out;
      }
      function toBuffer(chunk) {
        if (Buffer2.isBuffer(chunk)) return chunk;
        if (chunk instanceof ArrayBuffer) return Buffer2.from(chunk);
        if (ArrayBuffer.isView(chunk)) return Buffer2.from(chunk.buffer, chunk.byteOffset, chunk.byteLength);
        return Buffer2.from(String(chunk ?? ""), "utf8");
      }
      function request(options, callback) {
        const proto = options.agent && options.agent.protocol || options.protocol || "http:";
        const port = options.port ? ":" + options.port : "";
        const path = options.path || "/";
        const url = `${proto}//${options.hostname}${port}${path}`;
        const headers = sanitizeHeaders(options.headers);
        const method = options.method || "GET";
        const controller = new AbortController();
        let timeoutId = null;
        const chunks = [];
        const req = {
          _errorCb: null,
          on(ev, cb) {
            if (ev === "error") this._errorCb = cb;
            return this;
          },
          setTimeout(ms, cb) {
            timeoutId = setTimeout(() => {
              try {
                controller.abort();
              } catch (_) {
              }
              if (typeof cb === "function") cb();
              if (this._errorCb) this._errorCb(new Error(`\u8BF7\u6C42\u8D85\u65F6(${ms}ms)`));
            }, ms);
            return this;
          },
          destroy() {
            try {
              controller.abort();
            } catch (_) {
            }
            return this;
          },
          write(chunk) {
            if (chunk !== void 0 && chunk !== null) chunks.push(chunk);
            return true;
          },
          end(chunk) {
            if (chunk !== void 0 && chunk !== null) chunks.push(chunk);
            fire();
            return this;
          }
        };
        function makeBody() {
          if (!chunks.length) return void 0;
          const bufs = chunks.map((c) => toBuffer(c));
          return Buffer2.concat(bufs);
        }
        async function fire() {
          try {
            const init = {
              method,
              headers,
              credentials: "include",
              redirect: "manual",
              signal: controller.signal
            };
            if (method !== "GET" && method !== "HEAD") {
              const body = makeBody();
              if (body) init.body = body;
            }
            const resp = await fetch(url, init);
            if (timeoutId) {
              clearTimeout(timeoutId);
              timeoutId = null;
            }
            let status = resp.status;
            let location = "";
            try {
              location = resp.headers.get("location") || "";
            } catch (_) {
            }
            const respHeaders = {};
            try {
              resp.headers.forEach((v, k) => {
                respHeaders[k.toLowerCase()] = v;
              });
            } catch (_) {
            }
            if (resp.type === "opaqueredirect" || status === 0) status = 302;
            if (location) respHeaders.location = location;
            const resObj = {
              statusCode: status,
              headers: respHeaders,
              _dataCbs: [],
              _endCbs: [],
              on(ev, cb) {
                if (ev === "data") this._dataCbs.push(cb);
                else if (ev === "end") this._endCbs.push(cb);
                return this;
              }
            };
            callback(resObj);
            if (resp.body && typeof resp.body.getReader === "function") {
              const reader = resp.body.getReader();
              for (; ; ) {
                const { done, value } = await reader.read();
                if (done) break;
                if (value && value.length) {
                  const b = Buffer2.from(value.buffer || value, value.byteOffset || 0, value.byteLength ?? value.length);
                  for (const cb of resObj._dataCbs) cb(b);
                }
              }
            } else {
              let ab = null;
              try {
                ab = await resp.arrayBuffer();
              } catch (_) {
              }
              if (ab && ab.byteLength) {
                const b = Buffer2.from(ab);
                for (const cb of resObj._dataCbs) cb(b);
              }
            }
            for (const cb of resObj._endCbs) cb();
          } catch (e) {
            if (timeoutId) {
              clearTimeout(timeoutId);
              timeoutId = null;
            }
            if (req._errorCb) req._errorCb(e);
          }
        }
        return req;
      }
      module.exports = { request };
    }
  });

  // extension/shim/http.js
  var require_http = __commonJS({
    "extension/shim/http.js"(exports, module) {
      "use strict";
      init_buffer_global();
      init_process_global();
      var net = require_net();
      var Agent = class {
        constructor() {
          this.protocol = "http:";
        }
      };
      var request = (options, callback) => net.request(
        Object.assign({}, options, { protocol: options.agent && options.agent.protocol || "http:" }),
        callback
      );
      module.exports = { request, Agent };
    }
  });

  // extension/shim/https.js
  var require_https = __commonJS({
    "extension/shim/https.js"(exports, module) {
      "use strict";
      init_buffer_global();
      init_process_global();
      var net = require_net();
      var Agent = class {
        constructor() {
          this.protocol = "https:";
        }
      };
      var request = (options, callback) => net.request(
        Object.assign({}, options, { protocol: options.agent && options.agent.protocol || "https:" }),
        callback
      );
      module.exports = { request, Agent };
    }
  });

  // node_modules/aes-js/index.js
  var require_aes_js = __commonJS({
    "node_modules/aes-js/index.js"(exports, module) {
      init_buffer_global();
      init_process_global();
      (function(root) {
        "use strict";
        function checkInt(value) {
          return parseInt(value) === value;
        }
        function checkInts(arrayish) {
          if (!checkInt(arrayish.length)) {
            return false;
          }
          for (var i = 0; i < arrayish.length; i++) {
            if (!checkInt(arrayish[i]) || arrayish[i] < 0 || arrayish[i] > 255) {
              return false;
            }
          }
          return true;
        }
        function coerceArray(arg, copy) {
          if (arg.buffer && arg.name === "Uint8Array") {
            if (copy) {
              if (arg.slice) {
                arg = arg.slice();
              } else {
                arg = Array.prototype.slice.call(arg);
              }
            }
            return arg;
          }
          if (Array.isArray(arg)) {
            if (!checkInts(arg)) {
              throw new Error("Array contains invalid value: " + arg);
            }
            return new Uint8Array(arg);
          }
          if (checkInt(arg.length) && checkInts(arg)) {
            return new Uint8Array(arg);
          }
          throw new Error("unsupported array-like object");
        }
        function createArray(length) {
          return new Uint8Array(length);
        }
        function copyArray(sourceArray, targetArray, targetStart, sourceStart, sourceEnd) {
          if (sourceStart != null || sourceEnd != null) {
            if (sourceArray.slice) {
              sourceArray = sourceArray.slice(sourceStart, sourceEnd);
            } else {
              sourceArray = Array.prototype.slice.call(sourceArray, sourceStart, sourceEnd);
            }
          }
          targetArray.set(sourceArray, targetStart);
        }
        var convertUtf8 = /* @__PURE__ */ (function() {
          function toBytes(text) {
            var result = [], i = 0;
            text = encodeURI(text);
            while (i < text.length) {
              var c = text.charCodeAt(i++);
              if (c === 37) {
                result.push(parseInt(text.substr(i, 2), 16));
                i += 2;
              } else {
                result.push(c);
              }
            }
            return coerceArray(result);
          }
          function fromBytes(bytes) {
            var result = [], i = 0;
            while (i < bytes.length) {
              var c = bytes[i];
              if (c < 128) {
                result.push(String.fromCharCode(c));
                i++;
              } else if (c > 191 && c < 224) {
                result.push(String.fromCharCode((c & 31) << 6 | bytes[i + 1] & 63));
                i += 2;
              } else {
                result.push(String.fromCharCode((c & 15) << 12 | (bytes[i + 1] & 63) << 6 | bytes[i + 2] & 63));
                i += 3;
              }
            }
            return result.join("");
          }
          return {
            toBytes,
            fromBytes
          };
        })();
        var convertHex = /* @__PURE__ */ (function() {
          function toBytes(text) {
            var result = [];
            for (var i = 0; i < text.length; i += 2) {
              result.push(parseInt(text.substr(i, 2), 16));
            }
            return result;
          }
          var Hex = "0123456789abcdef";
          function fromBytes(bytes) {
            var result = [];
            for (var i = 0; i < bytes.length; i++) {
              var v = bytes[i];
              result.push(Hex[(v & 240) >> 4] + Hex[v & 15]);
            }
            return result.join("");
          }
          return {
            toBytes,
            fromBytes
          };
        })();
        var numberOfRounds = { 16: 10, 24: 12, 32: 14 };
        var rcon = [1, 2, 4, 8, 16, 32, 64, 128, 27, 54, 108, 216, 171, 77, 154, 47, 94, 188, 99, 198, 151, 53, 106, 212, 179, 125, 250, 239, 197, 145];
        var S = [99, 124, 119, 123, 242, 107, 111, 197, 48, 1, 103, 43, 254, 215, 171, 118, 202, 130, 201, 125, 250, 89, 71, 240, 173, 212, 162, 175, 156, 164, 114, 192, 183, 253, 147, 38, 54, 63, 247, 204, 52, 165, 229, 241, 113, 216, 49, 21, 4, 199, 35, 195, 24, 150, 5, 154, 7, 18, 128, 226, 235, 39, 178, 117, 9, 131, 44, 26, 27, 110, 90, 160, 82, 59, 214, 179, 41, 227, 47, 132, 83, 209, 0, 237, 32, 252, 177, 91, 106, 203, 190, 57, 74, 76, 88, 207, 208, 239, 170, 251, 67, 77, 51, 133, 69, 249, 2, 127, 80, 60, 159, 168, 81, 163, 64, 143, 146, 157, 56, 245, 188, 182, 218, 33, 16, 255, 243, 210, 205, 12, 19, 236, 95, 151, 68, 23, 196, 167, 126, 61, 100, 93, 25, 115, 96, 129, 79, 220, 34, 42, 144, 136, 70, 238, 184, 20, 222, 94, 11, 219, 224, 50, 58, 10, 73, 6, 36, 92, 194, 211, 172, 98, 145, 149, 228, 121, 231, 200, 55, 109, 141, 213, 78, 169, 108, 86, 244, 234, 101, 122, 174, 8, 186, 120, 37, 46, 28, 166, 180, 198, 232, 221, 116, 31, 75, 189, 139, 138, 112, 62, 181, 102, 72, 3, 246, 14, 97, 53, 87, 185, 134, 193, 29, 158, 225, 248, 152, 17, 105, 217, 142, 148, 155, 30, 135, 233, 206, 85, 40, 223, 140, 161, 137, 13, 191, 230, 66, 104, 65, 153, 45, 15, 176, 84, 187, 22];
        var Si = [82, 9, 106, 213, 48, 54, 165, 56, 191, 64, 163, 158, 129, 243, 215, 251, 124, 227, 57, 130, 155, 47, 255, 135, 52, 142, 67, 68, 196, 222, 233, 203, 84, 123, 148, 50, 166, 194, 35, 61, 238, 76, 149, 11, 66, 250, 195, 78, 8, 46, 161, 102, 40, 217, 36, 178, 118, 91, 162, 73, 109, 139, 209, 37, 114, 248, 246, 100, 134, 104, 152, 22, 212, 164, 92, 204, 93, 101, 182, 146, 108, 112, 72, 80, 253, 237, 185, 218, 94, 21, 70, 87, 167, 141, 157, 132, 144, 216, 171, 0, 140, 188, 211, 10, 247, 228, 88, 5, 184, 179, 69, 6, 208, 44, 30, 143, 202, 63, 15, 2, 193, 175, 189, 3, 1, 19, 138, 107, 58, 145, 17, 65, 79, 103, 220, 234, 151, 242, 207, 206, 240, 180, 230, 115, 150, 172, 116, 34, 231, 173, 53, 133, 226, 249, 55, 232, 28, 117, 223, 110, 71, 241, 26, 113, 29, 41, 197, 137, 111, 183, 98, 14, 170, 24, 190, 27, 252, 86, 62, 75, 198, 210, 121, 32, 154, 219, 192, 254, 120, 205, 90, 244, 31, 221, 168, 51, 136, 7, 199, 49, 177, 18, 16, 89, 39, 128, 236, 95, 96, 81, 127, 169, 25, 181, 74, 13, 45, 229, 122, 159, 147, 201, 156, 239, 160, 224, 59, 77, 174, 42, 245, 176, 200, 235, 187, 60, 131, 83, 153, 97, 23, 43, 4, 126, 186, 119, 214, 38, 225, 105, 20, 99, 85, 33, 12, 125];
        var T1 = [3328402341, 4168907908, 4000806809, 4135287693, 4294111757, 3597364157, 3731845041, 2445657428, 1613770832, 33620227, 3462883241, 1445669757, 3892248089, 3050821474, 1303096294, 3967186586, 2412431941, 528646813, 2311702848, 4202528135, 4026202645, 2992200171, 2387036105, 4226871307, 1101901292, 3017069671, 1604494077, 1169141738, 597466303, 1403299063, 3832705686, 2613100635, 1974974402, 3791519004, 1033081774, 1277568618, 1815492186, 2118074177, 4126668546, 2211236943, 1748251740, 1369810420, 3521504564, 4193382664, 3799085459, 2883115123, 1647391059, 706024767, 134480908, 2512897874, 1176707941, 2646852446, 806885416, 932615841, 168101135, 798661301, 235341577, 605164086, 461406363, 3756188221, 3454790438, 1311188841, 2142417613, 3933566367, 302582043, 495158174, 1479289972, 874125870, 907746093, 3698224818, 3025820398, 1537253627, 2756858614, 1983593293, 3084310113, 2108928974, 1378429307, 3722699582, 1580150641, 327451799, 2790478837, 3117535592, 0, 3253595436, 1075847264, 3825007647, 2041688520, 3059440621, 3563743934, 2378943302, 1740553945, 1916352843, 2487896798, 2555137236, 2958579944, 2244988746, 3151024235, 3320835882, 1336584933, 3992714006, 2252555205, 2588757463, 1714631509, 293963156, 2319795663, 3925473552, 67240454, 4269768577, 2689618160, 2017213508, 631218106, 1269344483, 2723238387, 1571005438, 2151694528, 93294474, 1066570413, 563977660, 1882732616, 4059428100, 1673313503, 2008463041, 2950355573, 1109467491, 537923632, 3858759450, 4260623118, 3218264685, 2177748300, 403442708, 638784309, 3287084079, 3193921505, 899127202, 2286175436, 773265209, 2479146071, 1437050866, 4236148354, 2050833735, 3362022572, 3126681063, 840505643, 3866325909, 3227541664, 427917720, 2655997905, 2749160575, 1143087718, 1412049534, 999329963, 193497219, 2353415882, 3354324521, 1807268051, 672404540, 2816401017, 3160301282, 369822493, 2916866934, 3688947771, 1681011286, 1949973070, 336202270, 2454276571, 201721354, 1210328172, 3093060836, 2680341085, 3184776046, 1135389935, 3294782118, 965841320, 831886756, 3554993207, 4068047243, 3588745010, 2345191491, 1849112409, 3664604599, 26054028, 2983581028, 2622377682, 1235855840, 3630984372, 2891339514, 4092916743, 3488279077, 3395642799, 4101667470, 1202630377, 268961816, 1874508501, 4034427016, 1243948399, 1546530418, 941366308, 1470539505, 1941222599, 2546386513, 3421038627, 2715671932, 3899946140, 1042226977, 2521517021, 1639824860, 227249030, 260737669, 3765465232, 2084453954, 1907733956, 3429263018, 2420656344, 100860677, 4160157185, 470683154, 3261161891, 1781871967, 2924959737, 1773779408, 394692241, 2579611992, 974986535, 664706745, 3655459128, 3958962195, 731420851, 571543859, 3530123707, 2849626480, 126783113, 865375399, 765172662, 1008606754, 361203602, 3387549984, 2278477385, 2857719295, 1344809080, 2782912378, 59542671, 1503764984, 160008576, 437062935, 1707065306, 3622233649, 2218934982, 3496503480, 2185314755, 697932208, 1512910199, 504303377, 2075177163, 2824099068, 1841019862, 739644986];
        var T2 = [2781242211, 2230877308, 2582542199, 2381740923, 234877682, 3184946027, 2984144751, 1418839493, 1348481072, 50462977, 2848876391, 2102799147, 434634494, 1656084439, 3863849899, 2599188086, 1167051466, 2636087938, 1082771913, 2281340285, 368048890, 3954334041, 3381544775, 201060592, 3963727277, 1739838676, 4250903202, 3930435503, 3206782108, 4149453988, 2531553906, 1536934080, 3262494647, 484572669, 2923271059, 1783375398, 1517041206, 1098792767, 49674231, 1334037708, 1550332980, 4098991525, 886171109, 150598129, 2481090929, 1940642008, 1398944049, 1059722517, 201851908, 1385547719, 1699095331, 1587397571, 674240536, 2704774806, 252314885, 3039795866, 151914247, 908333586, 2602270848, 1038082786, 651029483, 1766729511, 3447698098, 2682942837, 454166793, 2652734339, 1951935532, 775166490, 758520603, 3000790638, 4004797018, 4217086112, 4137964114, 1299594043, 1639438038, 3464344499, 2068982057, 1054729187, 1901997871, 2534638724, 4121318227, 1757008337, 0, 750906861, 1614815264, 535035132, 3363418545, 3988151131, 3201591914, 1183697867, 3647454910, 1265776953, 3734260298, 3566750796, 3903871064, 1250283471, 1807470800, 717615087, 3847203498, 384695291, 3313910595, 3617213773, 1432761139, 2484176261, 3481945413, 283769337, 100925954, 2180939647, 4037038160, 1148730428, 3123027871, 3813386408, 4087501137, 4267549603, 3229630528, 2315620239, 2906624658, 3156319645, 1215313976, 82966005, 3747855548, 3245848246, 1974459098, 1665278241, 807407632, 451280895, 251524083, 1841287890, 1283575245, 337120268, 891687699, 801369324, 3787349855, 2721421207, 3431482436, 959321879, 1469301956, 4065699751, 2197585534, 1199193405, 2898814052, 3887750493, 724703513, 2514908019, 2696962144, 2551808385, 3516813135, 2141445340, 1715741218, 2119445034, 2872807568, 2198571144, 3398190662, 700968686, 3547052216, 1009259540, 2041044702, 3803995742, 487983883, 1991105499, 1004265696, 1449407026, 1316239930, 504629770, 3683797321, 168560134, 1816667172, 3837287516, 1570751170, 1857934291, 4014189740, 2797888098, 2822345105, 2754712981, 936633572, 2347923833, 852879335, 1133234376, 1500395319, 3084545389, 2348912013, 1689376213, 3533459022, 3762923945, 3034082412, 4205598294, 133428468, 634383082, 2949277029, 2398386810, 3913789102, 403703816, 3580869306, 2297460856, 1867130149, 1918643758, 607656988, 4049053350, 3346248884, 1368901318, 600565992, 2090982877, 2632479860, 557719327, 3717614411, 3697393085, 2249034635, 2232388234, 2430627952, 1115438654, 3295786421, 2865522278, 3633334344, 84280067, 33027830, 303828494, 2747425121, 1600795957, 4188952407, 3496589753, 2434238086, 1486471617, 658119965, 3106381470, 953803233, 334231800, 3005978776, 857870609, 3151128937, 1890179545, 2298973838, 2805175444, 3056442267, 574365214, 2450884487, 550103529, 1233637070, 4289353045, 2018519080, 2057691103, 2399374476, 4166623649, 2148108681, 387583245, 3664101311, 836232934, 3330556482, 3100665960, 3280093505, 2955516313, 2002398509, 287182607, 3413881008, 4238890068, 3597515707, 975967766];
        var T3 = [1671808611, 2089089148, 2006576759, 2072901243, 4061003762, 1807603307, 1873927791, 3310653893, 810573872, 16974337, 1739181671, 729634347, 4263110654, 3613570519, 2883997099, 1989864566, 3393556426, 2191335298, 3376449993, 2106063485, 4195741690, 1508618841, 1204391495, 4027317232, 2917941677, 3563566036, 2734514082, 2951366063, 2629772188, 2767672228, 1922491506, 3227229120, 3082974647, 4246528509, 2477669779, 644500518, 911895606, 1061256767, 4144166391, 3427763148, 878471220, 2784252325, 3845444069, 4043897329, 1905517169, 3631459288, 827548209, 356461077, 67897348, 3344078279, 593839651, 3277757891, 405286936, 2527147926, 84871685, 2595565466, 118033927, 305538066, 2157648768, 3795705826, 3945188843, 661212711, 2999812018, 1973414517, 152769033, 2208177539, 745822252, 439235610, 455947803, 1857215598, 1525593178, 2700827552, 1391895634, 994932283, 3596728278, 3016654259, 695947817, 3812548067, 795958831, 2224493444, 1408607827, 3513301457, 0, 3979133421, 543178784, 4229948412, 2982705585, 1542305371, 1790891114, 3410398667, 3201918910, 961245753, 1256100938, 1289001036, 1491644504, 3477767631, 3496721360, 4012557807, 2867154858, 4212583931, 1137018435, 1305975373, 861234739, 2241073541, 1171229253, 4178635257, 33948674, 2139225727, 1357946960, 1011120188, 2679776671, 2833468328, 1374921297, 2751356323, 1086357568, 2408187279, 2460827538, 2646352285, 944271416, 4110742005, 3168756668, 3066132406, 3665145818, 560153121, 271589392, 4279952895, 4077846003, 3530407890, 3444343245, 202643468, 322250259, 3962553324, 1608629855, 2543990167, 1154254916, 389623319, 3294073796, 2817676711, 2122513534, 1028094525, 1689045092, 1575467613, 422261273, 1939203699, 1621147744, 2174228865, 1339137615, 3699352540, 577127458, 712922154, 2427141008, 2290289544, 1187679302, 3995715566, 3100863416, 339486740, 3732514782, 1591917662, 186455563, 3681988059, 3762019296, 844522546, 978220090, 169743370, 1239126601, 101321734, 611076132, 1558493276, 3260915650, 3547250131, 2901361580, 1655096418, 2443721105, 2510565781, 3828863972, 2039214713, 3878868455, 3359869896, 928607799, 1840765549, 2374762893, 3580146133, 1322425422, 2850048425, 1823791212, 1459268694, 4094161908, 3928346602, 1706019429, 2056189050, 2934523822, 135794696, 3134549946, 2022240376, 628050469, 779246638, 472135708, 2800834470, 3032970164, 3327236038, 3894660072, 3715932637, 1956440180, 522272287, 1272813131, 3185336765, 2340818315, 2323976074, 1888542832, 1044544574, 3049550261, 1722469478, 1222152264, 50660867, 4127324150, 236067854, 1638122081, 895445557, 1475980887, 3117443513, 2257655686, 3243809217, 489110045, 2662934430, 3778599393, 4162055160, 2561878936, 288563729, 1773916777, 3648039385, 2391345038, 2493985684, 2612407707, 505560094, 2274497927, 3911240169, 3460925390, 1442818645, 678973480, 3749357023, 2358182796, 2717407649, 2306869641, 219617805, 3218761151, 3862026214, 1120306242, 1756942440, 1103331905, 2578459033, 762796589, 252780047, 2966125488, 1425844308, 3151392187, 372911126];
        var T4 = [1667474886, 2088535288, 2004326894, 2071694838, 4075949567, 1802223062, 1869591006, 3318043793, 808472672, 16843522, 1734846926, 724270422, 4278065639, 3621216949, 2880169549, 1987484396, 3402253711, 2189597983, 3385409673, 2105378810, 4210693615, 1499065266, 1195886990, 4042263547, 2913856577, 3570689971, 2728590687, 2947541573, 2627518243, 2762274643, 1920112356, 3233831835, 3082273397, 4261223649, 2475929149, 640051788, 909531756, 1061110142, 4160160501, 3435941763, 875846760, 2779116625, 3857003729, 4059105529, 1903268834, 3638064043, 825316194, 353713962, 67374088, 3351728789, 589522246, 3284360861, 404236336, 2526454071, 84217610, 2593830191, 117901582, 303183396, 2155911963, 3806477791, 3958056653, 656894286, 2998062463, 1970642922, 151591698, 2206440989, 741110872, 437923380, 454765878, 1852748508, 1515908788, 2694904667, 1381168804, 993742198, 3604373943, 3014905469, 690584402, 3823320797, 791638366, 2223281939, 1398011302, 3520161977, 0, 3991743681, 538992704, 4244381667, 2981218425, 1532751286, 1785380564, 3419096717, 3200178535, 960056178, 1246420628, 1280103576, 1482221744, 3486468741, 3503319995, 4025428677, 2863326543, 4227536621, 1128514950, 1296947098, 859002214, 2240123921, 1162203018, 4193849577, 33687044, 2139062782, 1347481760, 1010582648, 2678045221, 2829640523, 1364325282, 2745433693, 1077985408, 2408548869, 2459086143, 2644360225, 943212656, 4126475505, 3166494563, 3065430391, 3671750063, 555836226, 269496352, 4294908645, 4092792573, 3537006015, 3452783745, 202118168, 320025894, 3974901699, 1600119230, 2543297077, 1145359496, 387397934, 3301201811, 2812801621, 2122220284, 1027426170, 1684319432, 1566435258, 421079858, 1936954854, 1616945344, 2172753945, 1330631070, 3705438115, 572679748, 707427924, 2425400123, 2290647819, 1179044492, 4008585671, 3099120491, 336870440, 3739122087, 1583276732, 185277718, 3688593069, 3772791771, 842159716, 976899700, 168435220, 1229577106, 101059084, 606366792, 1549591736, 3267517855, 3553849021, 2897014595, 1650632388, 2442242105, 2509612081, 3840161747, 2038008818, 3890688725, 3368567691, 926374254, 1835907034, 2374863873, 3587531953, 1313788572, 2846482505, 1819063512, 1448540844, 4109633523, 3941213647, 1701162954, 2054852340, 2930698567, 134748176, 3132806511, 2021165296, 623210314, 774795868, 471606328, 2795958615, 3031746419, 3334885783, 3907527627, 3722280097, 1953799400, 522133822, 1263263126, 3183336545, 2341176845, 2324333839, 1886425312, 1044267644, 3048588401, 1718004428, 1212733584, 50529542, 4143317495, 235803164, 1633788866, 892690282, 1465383342, 3115962473, 2256965911, 3250673817, 488449850, 2661202215, 3789633753, 4177007595, 2560144171, 286339874, 1768537042, 3654906025, 2391705863, 2492770099, 2610673197, 505291324, 2273808917, 3924369609, 3469625735, 1431699370, 673740880, 3755965093, 2358021891, 2711746649, 2307489801, 218961690, 3217021541, 3873845719, 1111672452, 1751693520, 1094828930, 2576986153, 757954394, 252645662, 2964376443, 1414855848, 3149649517, 370555436];
        var T5 = [1374988112, 2118214995, 437757123, 975658646, 1001089995, 530400753, 2902087851, 1273168787, 540080725, 2910219766, 2295101073, 4110568485, 1340463100, 3307916247, 641025152, 3043140495, 3736164937, 632953703, 1172967064, 1576976609, 3274667266, 2169303058, 2370213795, 1809054150, 59727847, 361929877, 3211623147, 2505202138, 3569255213, 1484005843, 1239443753, 2395588676, 1975683434, 4102977912, 2572697195, 666464733, 3202437046, 4035489047, 3374361702, 2110667444, 1675577880, 3843699074, 2538681184, 1649639237, 2976151520, 3144396420, 4269907996, 4178062228, 1883793496, 2403728665, 2497604743, 1383856311, 2876494627, 1917518562, 3810496343, 1716890410, 3001755655, 800440835, 2261089178, 3543599269, 807962610, 599762354, 33778362, 3977675356, 2328828971, 2809771154, 4077384432, 1315562145, 1708848333, 101039829, 3509871135, 3299278474, 875451293, 2733856160, 92987698, 2767645557, 193195065, 1080094634, 1584504582, 3178106961, 1042385657, 2531067453, 3711829422, 1306967366, 2438237621, 1908694277, 67556463, 1615861247, 429456164, 3602770327, 2302690252, 1742315127, 2968011453, 126454664, 3877198648, 2043211483, 2709260871, 2084704233, 4169408201, 0, 159417987, 841739592, 504459436, 1817866830, 4245618683, 260388950, 1034867998, 908933415, 168810852, 1750902305, 2606453969, 607530554, 202008497, 2472011535, 3035535058, 463180190, 2160117071, 1641816226, 1517767529, 470948374, 3801332234, 3231722213, 1008918595, 303765277, 235474187, 4069246893, 766945465, 337553864, 1475418501, 2943682380, 4003061179, 2743034109, 4144047775, 1551037884, 1147550661, 1543208500, 2336434550, 3408119516, 3069049960, 3102011747, 3610369226, 1113818384, 328671808, 2227573024, 2236228733, 3535486456, 2935566865, 3341394285, 496906059, 3702665459, 226906860, 2009195472, 733156972, 2842737049, 294930682, 1206477858, 2835123396, 2700099354, 1451044056, 573804783, 2269728455, 3644379585, 2362090238, 2564033334, 2801107407, 2776292904, 3669462566, 1068351396, 742039012, 1350078989, 1784663195, 1417561698, 4136440770, 2430122216, 775550814, 2193862645, 2673705150, 1775276924, 1876241833, 3475313331, 3366754619, 270040487, 3902563182, 3678124923, 3441850377, 1851332852, 3969562369, 2203032232, 3868552805, 2868897406, 566021896, 4011190502, 3135740889, 1248802510, 3936291284, 699432150, 832877231, 708780849, 3332740144, 899835584, 1951317047, 4236429990, 3767586992, 866637845, 4043610186, 1106041591, 2144161806, 395441711, 1984812685, 1139781709, 3433712980, 3835036895, 2664543715, 1282050075, 3240894392, 1181045119, 2640243204, 25965917, 4203181171, 4211818798, 3009879386, 2463879762, 3910161971, 1842759443, 2597806476, 933301370, 1509430414, 3943906441, 3467192302, 3076639029, 3776767469, 2051518780, 2631065433, 1441952575, 404016761, 1942435775, 1408749034, 1610459739, 3745345300, 2017778566, 3400528769, 3110650942, 941896748, 3265478751, 371049330, 3168937228, 675039627, 4279080257, 967311729, 135050206, 3635733660, 1683407248, 2076935265, 3576870512, 1215061108, 3501741890];
        var T6 = [1347548327, 1400783205, 3273267108, 2520393566, 3409685355, 4045380933, 2880240216, 2471224067, 1428173050, 4138563181, 2441661558, 636813900, 4233094615, 3620022987, 2149987652, 2411029155, 1239331162, 1730525723, 2554718734, 3781033664, 46346101, 310463728, 2743944855, 3328955385, 3875770207, 2501218972, 3955191162, 3667219033, 768917123, 3545789473, 692707433, 1150208456, 1786102409, 2029293177, 1805211710, 3710368113, 3065962831, 401639597, 1724457132, 3028143674, 409198410, 2196052529, 1620529459, 1164071807, 3769721975, 2226875310, 486441376, 2499348523, 1483753576, 428819965, 2274680428, 3075636216, 598438867, 3799141122, 1474502543, 711349675, 129166120, 53458370, 2592523643, 2782082824, 4063242375, 2988687269, 3120694122, 1559041666, 730517276, 2460449204, 4042459122, 2706270690, 3446004468, 3573941694, 533804130, 2328143614, 2637442643, 2695033685, 839224033, 1973745387, 957055980, 2856345839, 106852767, 1371368976, 4181598602, 1033297158, 2933734917, 1179510461, 3046200461, 91341917, 1862534868, 4284502037, 605657339, 2547432937, 3431546947, 2003294622, 3182487618, 2282195339, 954669403, 3682191598, 1201765386, 3917234703, 3388507166, 0, 2198438022, 1211247597, 2887651696, 1315723890, 4227665663, 1443857720, 507358933, 657861945, 1678381017, 560487590, 3516619604, 975451694, 2970356327, 261314535, 3535072918, 2652609425, 1333838021, 2724322336, 1767536459, 370938394, 182621114, 3854606378, 1128014560, 487725847, 185469197, 2918353863, 3106780840, 3356761769, 2237133081, 1286567175, 3152976349, 4255350624, 2683765030, 3160175349, 3309594171, 878443390, 1988838185, 3704300486, 1756818940, 1673061617, 3403100636, 272786309, 1075025698, 545572369, 2105887268, 4174560061, 296679730, 1841768865, 1260232239, 4091327024, 3960309330, 3497509347, 1814803222, 2578018489, 4195456072, 575138148, 3299409036, 446754879, 3629546796, 4011996048, 3347532110, 3252238545, 4270639778, 915985419, 3483825537, 681933534, 651868046, 2755636671, 3828103837, 223377554, 2607439820, 1649704518, 3270937875, 3901806776, 1580087799, 4118987695, 3198115200, 2087309459, 2842678573, 3016697106, 1003007129, 2802849917, 1860738147, 2077965243, 164439672, 4100872472, 32283319, 2827177882, 1709610350, 2125135846, 136428751, 3874428392, 3652904859, 3460984630, 3572145929, 3593056380, 2939266226, 824852259, 818324884, 3224740454, 930369212, 2801566410, 2967507152, 355706840, 1257309336, 4148292826, 243256656, 790073846, 2373340630, 1296297904, 1422699085, 3756299780, 3818836405, 457992840, 3099667487, 2135319889, 77422314, 1560382517, 1945798516, 788204353, 1521706781, 1385356242, 870912086, 325965383, 2358957921, 2050466060, 2388260884, 2313884476, 4006521127, 901210569, 3990953189, 1014646705, 1503449823, 1062597235, 2031621326, 3212035895, 3931371469, 1533017514, 350174575, 2256028891, 2177544179, 1052338372, 741876788, 1606591296, 1914052035, 213705253, 2334669897, 1107234197, 1899603969, 3725069491, 2631447780, 2422494913, 1635502980, 1893020342, 1950903388, 1120974935];
        var T7 = [2807058932, 1699970625, 2764249623, 1586903591, 1808481195, 1173430173, 1487645946, 59984867, 4199882800, 1844882806, 1989249228, 1277555970, 3623636965, 3419915562, 1149249077, 2744104290, 1514790577, 459744698, 244860394, 3235995134, 1963115311, 4027744588, 2544078150, 4190530515, 1608975247, 2627016082, 2062270317, 1507497298, 2200818878, 567498868, 1764313568, 3359936201, 2305455554, 2037970062, 1047239e3, 1910319033, 1337376481, 2904027272, 2892417312, 984907214, 1243112415, 830661914, 861968209, 2135253587, 2011214180, 2927934315, 2686254721, 731183368, 1750626376, 4246310725, 1820824798, 4172763771, 3542330227, 48394827, 2404901663, 2871682645, 671593195, 3254988725, 2073724613, 145085239, 2280796200, 2779915199, 1790575107, 2187128086, 472615631, 3029510009, 4075877127, 3802222185, 4107101658, 3201631749, 1646252340, 4270507174, 1402811438, 1436590835, 3778151818, 3950355702, 3963161475, 4020912224, 2667994737, 273792366, 2331590177, 104699613, 95345982, 3175501286, 2377486676, 1560637892, 3564045318, 369057872, 4213447064, 3919042237, 1137477952, 2658625497, 1119727848, 2340947849, 1530455833, 4007360968, 172466556, 266959938, 516552836, 0, 2256734592, 3980931627, 1890328081, 1917742170, 4294704398, 945164165, 3575528878, 958871085, 3647212047, 2787207260, 1423022939, 775562294, 1739656202, 3876557655, 2530391278, 2443058075, 3310321856, 547512796, 1265195639, 437656594, 3121275539, 719700128, 3762502690, 387781147, 218828297, 3350065803, 2830708150, 2848461854, 428169201, 122466165, 3720081049, 1627235199, 648017665, 4122762354, 1002783846, 2117360635, 695634755, 3336358691, 4234721005, 4049844452, 3704280881, 2232435299, 574624663, 287343814, 612205898, 1039717051, 840019705, 2708326185, 793451934, 821288114, 1391201670, 3822090177, 376187827, 3113855344, 1224348052, 1679968233, 2361698556, 1058709744, 752375421, 2431590963, 1321699145, 3519142200, 2734591178, 188127444, 2177869557, 3727205754, 2384911031, 3215212461, 2648976442, 2450346104, 3432737375, 1180849278, 331544205, 3102249176, 4150144569, 2952102595, 2159976285, 2474404304, 766078933, 313773861, 2570832044, 2108100632, 1668212892, 3145456443, 2013908262, 418672217, 3070356634, 2594734927, 1852171925, 3867060991, 3473416636, 3907448597, 2614737639, 919489135, 164948639, 2094410160, 2997825956, 590424639, 2486224549, 1723872674, 3157750862, 3399941250, 3501252752, 3625268135, 2555048196, 3673637356, 1343127501, 4130281361, 3599595085, 2957853679, 1297403050, 81781910, 3051593425, 2283490410, 532201772, 1367295589, 3926170974, 895287692, 1953757831, 1093597963, 492483431, 3528626907, 1446242576, 1192455638, 1636604631, 209336225, 344873464, 1015671571, 669961897, 3375740769, 3857572124, 2973530695, 3747192018, 1933530610, 3464042516, 935293895, 3454686199, 2858115069, 1863638845, 3683022916, 4085369519, 3292445032, 875313188, 1080017571, 3279033885, 621591778, 1233856572, 2504130317, 24197544, 3017672716, 3835484340, 3247465558, 2220981195, 3060847922, 1551124588, 1463996600];
        var T8 = [4104605777, 1097159550, 396673818, 660510266, 2875968315, 2638606623, 4200115116, 3808662347, 821712160, 1986918061, 3430322568, 38544885, 3856137295, 718002117, 893681702, 1654886325, 2975484382, 3122358053, 3926825029, 4274053469, 796197571, 1290801793, 1184342925, 3556361835, 2405426947, 2459735317, 1836772287, 1381620373, 3196267988, 1948373848, 3764988233, 3385345166, 3263785589, 2390325492, 1480485785, 3111247143, 3780097726, 2293045232, 548169417, 3459953789, 3746175075, 439452389, 1362321559, 1400849762, 1685577905, 1806599355, 2174754046, 137073913, 1214797936, 1174215055, 3731654548, 2079897426, 1943217067, 1258480242, 529487843, 1437280870, 3945269170, 3049390895, 3313212038, 923313619, 679998e3, 3215307299, 57326082, 377642221, 3474729866, 2041877159, 133361907, 1776460110, 3673476453, 96392454, 878845905, 2801699524, 777231668, 4082475170, 2330014213, 4142626212, 2213296395, 1626319424, 1906247262, 1846563261, 562755902, 3708173718, 1040559837, 3871163981, 1418573201, 3294430577, 114585348, 1343618912, 2566595609, 3186202582, 1078185097, 3651041127, 3896688048, 2307622919, 425408743, 3371096953, 2081048481, 1108339068, 2216610296, 0, 2156299017, 736970802, 292596766, 1517440620, 251657213, 2235061775, 2933202493, 758720310, 265905162, 1554391400, 1532285339, 908999204, 174567692, 1474760595, 4002861748, 2610011675, 3234156416, 3693126241, 2001430874, 303699484, 2478443234, 2687165888, 585122620, 454499602, 151849742, 2345119218, 3064510765, 514443284, 4044981591, 1963412655, 2581445614, 2137062819, 19308535, 1928707164, 1715193156, 4219352155, 1126790795, 600235211, 3992742070, 3841024952, 836553431, 1669664834, 2535604243, 3323011204, 1243905413, 3141400786, 4180808110, 698445255, 2653899549, 2989552604, 2253581325, 3252932727, 3004591147, 1891211689, 2487810577, 3915653703, 4237083816, 4030667424, 2100090966, 865136418, 1229899655, 953270745, 3399679628, 3557504664, 4118925222, 2061379749, 3079546586, 2915017791, 983426092, 2022837584, 1607244650, 2118541908, 2366882550, 3635996816, 972512814, 3283088770, 1568718495, 3499326569, 3576539503, 621982671, 2895723464, 410887952, 2623762152, 1002142683, 645401037, 1494807662, 2595684844, 1335535747, 2507040230, 4293295786, 3167684641, 367585007, 3885750714, 1865862730, 2668221674, 2960971305, 2763173681, 1059270954, 2777952454, 2724642869, 1320957812, 2194319100, 2429595872, 2815956275, 77089521, 3973773121, 3444575871, 2448830231, 1305906550, 4021308739, 2857194700, 2516901860, 3518358430, 1787304780, 740276417, 1699839814, 1592394909, 2352307457, 2272556026, 188821243, 1729977011, 3687994002, 274084841, 3594982253, 3613494426, 2701949495, 4162096729, 322734571, 2837966542, 1640576439, 484830689, 1202797690, 3537852828, 4067639125, 349075736, 3342319475, 4157467219, 4255800159, 1030690015, 1155237496, 2951971274, 1757691577, 607398968, 2738905026, 499347990, 3794078908, 1011452712, 227885567, 2818666809, 213114376, 3034881240, 1455525988, 3414450555, 850817237, 1817998408, 3092726480];
        var U1 = [0, 235474187, 470948374, 303765277, 941896748, 908933415, 607530554, 708780849, 1883793496, 2118214995, 1817866830, 1649639237, 1215061108, 1181045119, 1417561698, 1517767529, 3767586992, 4003061179, 4236429990, 4069246893, 3635733660, 3602770327, 3299278474, 3400528769, 2430122216, 2664543715, 2362090238, 2193862645, 2835123396, 2801107407, 3035535058, 3135740889, 3678124923, 3576870512, 3341394285, 3374361702, 3810496343, 3977675356, 4279080257, 4043610186, 2876494627, 2776292904, 3076639029, 3110650942, 2472011535, 2640243204, 2403728665, 2169303058, 1001089995, 899835584, 666464733, 699432150, 59727847, 226906860, 530400753, 294930682, 1273168787, 1172967064, 1475418501, 1509430414, 1942435775, 2110667444, 1876241833, 1641816226, 2910219766, 2743034109, 2976151520, 3211623147, 2505202138, 2606453969, 2302690252, 2269728455, 3711829422, 3543599269, 3240894392, 3475313331, 3843699074, 3943906441, 4178062228, 4144047775, 1306967366, 1139781709, 1374988112, 1610459739, 1975683434, 2076935265, 1775276924, 1742315127, 1034867998, 866637845, 566021896, 800440835, 92987698, 193195065, 429456164, 395441711, 1984812685, 2017778566, 1784663195, 1683407248, 1315562145, 1080094634, 1383856311, 1551037884, 101039829, 135050206, 437757123, 337553864, 1042385657, 807962610, 573804783, 742039012, 2531067453, 2564033334, 2328828971, 2227573024, 2935566865, 2700099354, 3001755655, 3168937228, 3868552805, 3902563182, 4203181171, 4102977912, 3736164937, 3501741890, 3265478751, 3433712980, 1106041591, 1340463100, 1576976609, 1408749034, 2043211483, 2009195472, 1708848333, 1809054150, 832877231, 1068351396, 766945465, 599762354, 159417987, 126454664, 361929877, 463180190, 2709260871, 2943682380, 3178106961, 3009879386, 2572697195, 2538681184, 2236228733, 2336434550, 3509871135, 3745345300, 3441850377, 3274667266, 3910161971, 3877198648, 4110568485, 4211818798, 2597806476, 2497604743, 2261089178, 2295101073, 2733856160, 2902087851, 3202437046, 2968011453, 3936291284, 3835036895, 4136440770, 4169408201, 3535486456, 3702665459, 3467192302, 3231722213, 2051518780, 1951317047, 1716890410, 1750902305, 1113818384, 1282050075, 1584504582, 1350078989, 168810852, 67556463, 371049330, 404016761, 841739592, 1008918595, 775550814, 540080725, 3969562369, 3801332234, 4035489047, 4269907996, 3569255213, 3669462566, 3366754619, 3332740144, 2631065433, 2463879762, 2160117071, 2395588676, 2767645557, 2868897406, 3102011747, 3069049960, 202008497, 33778362, 270040487, 504459436, 875451293, 975658646, 675039627, 641025152, 2084704233, 1917518562, 1615861247, 1851332852, 1147550661, 1248802510, 1484005843, 1451044056, 933301370, 967311729, 733156972, 632953703, 260388950, 25965917, 328671808, 496906059, 1206477858, 1239443753, 1543208500, 1441952575, 2144161806, 1908694277, 1675577880, 1842759443, 3610369226, 3644379585, 3408119516, 3307916247, 4011190502, 3776767469, 4077384432, 4245618683, 2809771154, 2842737049, 3144396420, 3043140495, 2673705150, 2438237621, 2203032232, 2370213795];
        var U2 = [0, 185469197, 370938394, 487725847, 741876788, 657861945, 975451694, 824852259, 1483753576, 1400783205, 1315723890, 1164071807, 1950903388, 2135319889, 1649704518, 1767536459, 2967507152, 3152976349, 2801566410, 2918353863, 2631447780, 2547432937, 2328143614, 2177544179, 3901806776, 3818836405, 4270639778, 4118987695, 3299409036, 3483825537, 3535072918, 3652904859, 2077965243, 1893020342, 1841768865, 1724457132, 1474502543, 1559041666, 1107234197, 1257309336, 598438867, 681933534, 901210569, 1052338372, 261314535, 77422314, 428819965, 310463728, 3409685355, 3224740454, 3710368113, 3593056380, 3875770207, 3960309330, 4045380933, 4195456072, 2471224067, 2554718734, 2237133081, 2388260884, 3212035895, 3028143674, 2842678573, 2724322336, 4138563181, 4255350624, 3769721975, 3955191162, 3667219033, 3516619604, 3431546947, 3347532110, 2933734917, 2782082824, 3099667487, 3016697106, 2196052529, 2313884476, 2499348523, 2683765030, 1179510461, 1296297904, 1347548327, 1533017514, 1786102409, 1635502980, 2087309459, 2003294622, 507358933, 355706840, 136428751, 53458370, 839224033, 957055980, 605657339, 790073846, 2373340630, 2256028891, 2607439820, 2422494913, 2706270690, 2856345839, 3075636216, 3160175349, 3573941694, 3725069491, 3273267108, 3356761769, 4181598602, 4063242375, 4011996048, 3828103837, 1033297158, 915985419, 730517276, 545572369, 296679730, 446754879, 129166120, 213705253, 1709610350, 1860738147, 1945798516, 2029293177, 1239331162, 1120974935, 1606591296, 1422699085, 4148292826, 4233094615, 3781033664, 3931371469, 3682191598, 3497509347, 3446004468, 3328955385, 2939266226, 2755636671, 3106780840, 2988687269, 2198438022, 2282195339, 2501218972, 2652609425, 1201765386, 1286567175, 1371368976, 1521706781, 1805211710, 1620529459, 2105887268, 1988838185, 533804130, 350174575, 164439672, 46346101, 870912086, 954669403, 636813900, 788204353, 2358957921, 2274680428, 2592523643, 2441661558, 2695033685, 2880240216, 3065962831, 3182487618, 3572145929, 3756299780, 3270937875, 3388507166, 4174560061, 4091327024, 4006521127, 3854606378, 1014646705, 930369212, 711349675, 560487590, 272786309, 457992840, 106852767, 223377554, 1678381017, 1862534868, 1914052035, 2031621326, 1211247597, 1128014560, 1580087799, 1428173050, 32283319, 182621114, 401639597, 486441376, 768917123, 651868046, 1003007129, 818324884, 1503449823, 1385356242, 1333838021, 1150208456, 1973745387, 2125135846, 1673061617, 1756818940, 2970356327, 3120694122, 2802849917, 2887651696, 2637442643, 2520393566, 2334669897, 2149987652, 3917234703, 3799141122, 4284502037, 4100872472, 3309594171, 3460984630, 3545789473, 3629546796, 2050466060, 1899603969, 1814803222, 1730525723, 1443857720, 1560382517, 1075025698, 1260232239, 575138148, 692707433, 878443390, 1062597235, 243256656, 91341917, 409198410, 325965383, 3403100636, 3252238545, 3704300486, 3620022987, 3874428392, 3990953189, 4042459122, 4227665663, 2460449204, 2578018489, 2226875310, 2411029155, 3198115200, 3046200461, 2827177882, 2743944855];
        var U3 = [0, 218828297, 437656594, 387781147, 875313188, 958871085, 775562294, 590424639, 1750626376, 1699970625, 1917742170, 2135253587, 1551124588, 1367295589, 1180849278, 1265195639, 3501252752, 3720081049, 3399941250, 3350065803, 3835484340, 3919042237, 4270507174, 4085369519, 3102249176, 3051593425, 2734591178, 2952102595, 2361698556, 2177869557, 2530391278, 2614737639, 3145456443, 3060847922, 2708326185, 2892417312, 2404901663, 2187128086, 2504130317, 2555048196, 3542330227, 3727205754, 3375740769, 3292445032, 3876557655, 3926170974, 4246310725, 4027744588, 1808481195, 1723872674, 1910319033, 2094410160, 1608975247, 1391201670, 1173430173, 1224348052, 59984867, 244860394, 428169201, 344873464, 935293895, 984907214, 766078933, 547512796, 1844882806, 1627235199, 2011214180, 2062270317, 1507497298, 1423022939, 1137477952, 1321699145, 95345982, 145085239, 532201772, 313773861, 830661914, 1015671571, 731183368, 648017665, 3175501286, 2957853679, 2807058932, 2858115069, 2305455554, 2220981195, 2474404304, 2658625497, 3575528878, 3625268135, 3473416636, 3254988725, 3778151818, 3963161475, 4213447064, 4130281361, 3599595085, 3683022916, 3432737375, 3247465558, 3802222185, 4020912224, 4172763771, 4122762354, 3201631749, 3017672716, 2764249623, 2848461854, 2331590177, 2280796200, 2431590963, 2648976442, 104699613, 188127444, 472615631, 287343814, 840019705, 1058709744, 671593195, 621591778, 1852171925, 1668212892, 1953757831, 2037970062, 1514790577, 1463996600, 1080017571, 1297403050, 3673637356, 3623636965, 3235995134, 3454686199, 4007360968, 3822090177, 4107101658, 4190530515, 2997825956, 3215212461, 2830708150, 2779915199, 2256734592, 2340947849, 2627016082, 2443058075, 172466556, 122466165, 273792366, 492483431, 1047239e3, 861968209, 612205898, 695634755, 1646252340, 1863638845, 2013908262, 1963115311, 1446242576, 1530455833, 1277555970, 1093597963, 1636604631, 1820824798, 2073724613, 1989249228, 1436590835, 1487645946, 1337376481, 1119727848, 164948639, 81781910, 331544205, 516552836, 1039717051, 821288114, 669961897, 719700128, 2973530695, 3157750862, 2871682645, 2787207260, 2232435299, 2283490410, 2667994737, 2450346104, 3647212047, 3564045318, 3279033885, 3464042516, 3980931627, 3762502690, 4150144569, 4199882800, 3070356634, 3121275539, 2904027272, 2686254721, 2200818878, 2384911031, 2570832044, 2486224549, 3747192018, 3528626907, 3310321856, 3359936201, 3950355702, 3867060991, 4049844452, 4234721005, 1739656202, 1790575107, 2108100632, 1890328081, 1402811438, 1586903591, 1233856572, 1149249077, 266959938, 48394827, 369057872, 418672217, 1002783846, 919489135, 567498868, 752375421, 209336225, 24197544, 376187827, 459744698, 945164165, 895287692, 574624663, 793451934, 1679968233, 1764313568, 2117360635, 1933530610, 1343127501, 1560637892, 1243112415, 1192455638, 3704280881, 3519142200, 3336358691, 3419915562, 3907448597, 3857572124, 4075877127, 4294704398, 3029510009, 3113855344, 2927934315, 2744104290, 2159976285, 2377486676, 2594734927, 2544078150];
        var U4 = [0, 151849742, 303699484, 454499602, 607398968, 758720310, 908999204, 1059270954, 1214797936, 1097159550, 1517440620, 1400849762, 1817998408, 1699839814, 2118541908, 2001430874, 2429595872, 2581445614, 2194319100, 2345119218, 3034881240, 3186202582, 2801699524, 2951971274, 3635996816, 3518358430, 3399679628, 3283088770, 4237083816, 4118925222, 4002861748, 3885750714, 1002142683, 850817237, 698445255, 548169417, 529487843, 377642221, 227885567, 77089521, 1943217067, 2061379749, 1640576439, 1757691577, 1474760595, 1592394909, 1174215055, 1290801793, 2875968315, 2724642869, 3111247143, 2960971305, 2405426947, 2253581325, 2638606623, 2487810577, 3808662347, 3926825029, 4044981591, 4162096729, 3342319475, 3459953789, 3576539503, 3693126241, 1986918061, 2137062819, 1685577905, 1836772287, 1381620373, 1532285339, 1078185097, 1229899655, 1040559837, 923313619, 740276417, 621982671, 439452389, 322734571, 137073913, 19308535, 3871163981, 4021308739, 4104605777, 4255800159, 3263785589, 3414450555, 3499326569, 3651041127, 2933202493, 2815956275, 3167684641, 3049390895, 2330014213, 2213296395, 2566595609, 2448830231, 1305906550, 1155237496, 1607244650, 1455525988, 1776460110, 1626319424, 2079897426, 1928707164, 96392454, 213114376, 396673818, 514443284, 562755902, 679998e3, 865136418, 983426092, 3708173718, 3557504664, 3474729866, 3323011204, 4180808110, 4030667424, 3945269170, 3794078908, 2507040230, 2623762152, 2272556026, 2390325492, 2975484382, 3092726480, 2738905026, 2857194700, 3973773121, 3856137295, 4274053469, 4157467219, 3371096953, 3252932727, 3673476453, 3556361835, 2763173681, 2915017791, 3064510765, 3215307299, 2156299017, 2307622919, 2459735317, 2610011675, 2081048481, 1963412655, 1846563261, 1729977011, 1480485785, 1362321559, 1243905413, 1126790795, 878845905, 1030690015, 645401037, 796197571, 274084841, 425408743, 38544885, 188821243, 3613494426, 3731654548, 3313212038, 3430322568, 4082475170, 4200115116, 3780097726, 3896688048, 2668221674, 2516901860, 2366882550, 2216610296, 3141400786, 2989552604, 2837966542, 2687165888, 1202797690, 1320957812, 1437280870, 1554391400, 1669664834, 1787304780, 1906247262, 2022837584, 265905162, 114585348, 499347990, 349075736, 736970802, 585122620, 972512814, 821712160, 2595684844, 2478443234, 2293045232, 2174754046, 3196267988, 3079546586, 2895723464, 2777952454, 3537852828, 3687994002, 3234156416, 3385345166, 4142626212, 4293295786, 3841024952, 3992742070, 174567692, 57326082, 410887952, 292596766, 777231668, 660510266, 1011452712, 893681702, 1108339068, 1258480242, 1343618912, 1494807662, 1715193156, 1865862730, 1948373848, 2100090966, 2701949495, 2818666809, 3004591147, 3122358053, 2235061775, 2352307457, 2535604243, 2653899549, 3915653703, 3764988233, 4219352155, 4067639125, 3444575871, 3294430577, 3746175075, 3594982253, 836553431, 953270745, 600235211, 718002117, 367585007, 484830689, 133361907, 251657213, 2041877159, 1891211689, 1806599355, 1654886325, 1568718495, 1418573201, 1335535747, 1184342925];
        function convertToInt32(bytes) {
          var result = [];
          for (var i = 0; i < bytes.length; i += 4) {
            result.push(
              bytes[i] << 24 | bytes[i + 1] << 16 | bytes[i + 2] << 8 | bytes[i + 3]
            );
          }
          return result;
        }
        var AES = function(key) {
          if (!(this instanceof AES)) {
            throw Error("AES must be instanitated with `new`");
          }
          Object.defineProperty(this, "key", {
            value: coerceArray(key, true)
          });
          this._prepare();
        };
        AES.prototype._prepare = function() {
          var rounds = numberOfRounds[this.key.length];
          if (rounds == null) {
            throw new Error("invalid key size (must be 16, 24 or 32 bytes)");
          }
          this._Ke = [];
          this._Kd = [];
          for (var i = 0; i <= rounds; i++) {
            this._Ke.push([0, 0, 0, 0]);
            this._Kd.push([0, 0, 0, 0]);
          }
          var roundKeyCount = (rounds + 1) * 4;
          var KC = this.key.length / 4;
          var tk = convertToInt32(this.key);
          var index;
          for (var i = 0; i < KC; i++) {
            index = i >> 2;
            this._Ke[index][i % 4] = tk[i];
            this._Kd[rounds - index][i % 4] = tk[i];
          }
          var rconpointer = 0;
          var t = KC, tt;
          while (t < roundKeyCount) {
            tt = tk[KC - 1];
            tk[0] ^= S[tt >> 16 & 255] << 24 ^ S[tt >> 8 & 255] << 16 ^ S[tt & 255] << 8 ^ S[tt >> 24 & 255] ^ rcon[rconpointer] << 24;
            rconpointer += 1;
            if (KC != 8) {
              for (var i = 1; i < KC; i++) {
                tk[i] ^= tk[i - 1];
              }
            } else {
              for (var i = 1; i < KC / 2; i++) {
                tk[i] ^= tk[i - 1];
              }
              tt = tk[KC / 2 - 1];
              tk[KC / 2] ^= S[tt & 255] ^ S[tt >> 8 & 255] << 8 ^ S[tt >> 16 & 255] << 16 ^ S[tt >> 24 & 255] << 24;
              for (var i = KC / 2 + 1; i < KC; i++) {
                tk[i] ^= tk[i - 1];
              }
            }
            var i = 0, r, c;
            while (i < KC && t < roundKeyCount) {
              r = t >> 2;
              c = t % 4;
              this._Ke[r][c] = tk[i];
              this._Kd[rounds - r][c] = tk[i++];
              t++;
            }
          }
          for (var r = 1; r < rounds; r++) {
            for (var c = 0; c < 4; c++) {
              tt = this._Kd[r][c];
              this._Kd[r][c] = U1[tt >> 24 & 255] ^ U2[tt >> 16 & 255] ^ U3[tt >> 8 & 255] ^ U4[tt & 255];
            }
          }
        };
        AES.prototype.encrypt = function(plaintext) {
          if (plaintext.length != 16) {
            throw new Error("invalid plaintext size (must be 16 bytes)");
          }
          var rounds = this._Ke.length - 1;
          var a = [0, 0, 0, 0];
          var t = convertToInt32(plaintext);
          for (var i = 0; i < 4; i++) {
            t[i] ^= this._Ke[0][i];
          }
          for (var r = 1; r < rounds; r++) {
            for (var i = 0; i < 4; i++) {
              a[i] = T1[t[i] >> 24 & 255] ^ T2[t[(i + 1) % 4] >> 16 & 255] ^ T3[t[(i + 2) % 4] >> 8 & 255] ^ T4[t[(i + 3) % 4] & 255] ^ this._Ke[r][i];
            }
            t = a.slice();
          }
          var result = createArray(16), tt;
          for (var i = 0; i < 4; i++) {
            tt = this._Ke[rounds][i];
            result[4 * i] = (S[t[i] >> 24 & 255] ^ tt >> 24) & 255;
            result[4 * i + 1] = (S[t[(i + 1) % 4] >> 16 & 255] ^ tt >> 16) & 255;
            result[4 * i + 2] = (S[t[(i + 2) % 4] >> 8 & 255] ^ tt >> 8) & 255;
            result[4 * i + 3] = (S[t[(i + 3) % 4] & 255] ^ tt) & 255;
          }
          return result;
        };
        AES.prototype.decrypt = function(ciphertext) {
          if (ciphertext.length != 16) {
            throw new Error("invalid ciphertext size (must be 16 bytes)");
          }
          var rounds = this._Kd.length - 1;
          var a = [0, 0, 0, 0];
          var t = convertToInt32(ciphertext);
          for (var i = 0; i < 4; i++) {
            t[i] ^= this._Kd[0][i];
          }
          for (var r = 1; r < rounds; r++) {
            for (var i = 0; i < 4; i++) {
              a[i] = T5[t[i] >> 24 & 255] ^ T6[t[(i + 3) % 4] >> 16 & 255] ^ T7[t[(i + 2) % 4] >> 8 & 255] ^ T8[t[(i + 1) % 4] & 255] ^ this._Kd[r][i];
            }
            t = a.slice();
          }
          var result = createArray(16), tt;
          for (var i = 0; i < 4; i++) {
            tt = this._Kd[rounds][i];
            result[4 * i] = (Si[t[i] >> 24 & 255] ^ tt >> 24) & 255;
            result[4 * i + 1] = (Si[t[(i + 3) % 4] >> 16 & 255] ^ tt >> 16) & 255;
            result[4 * i + 2] = (Si[t[(i + 2) % 4] >> 8 & 255] ^ tt >> 8) & 255;
            result[4 * i + 3] = (Si[t[(i + 1) % 4] & 255] ^ tt) & 255;
          }
          return result;
        };
        var ModeOfOperationECB = function(key) {
          if (!(this instanceof ModeOfOperationECB)) {
            throw Error("AES must be instanitated with `new`");
          }
          this.description = "Electronic Code Block";
          this.name = "ecb";
          this._aes = new AES(key);
        };
        ModeOfOperationECB.prototype.encrypt = function(plaintext) {
          plaintext = coerceArray(plaintext);
          if (plaintext.length % 16 !== 0) {
            throw new Error("invalid plaintext size (must be multiple of 16 bytes)");
          }
          var ciphertext = createArray(plaintext.length);
          var block = createArray(16);
          for (var i = 0; i < plaintext.length; i += 16) {
            copyArray(plaintext, block, 0, i, i + 16);
            block = this._aes.encrypt(block);
            copyArray(block, ciphertext, i);
          }
          return ciphertext;
        };
        ModeOfOperationECB.prototype.decrypt = function(ciphertext) {
          ciphertext = coerceArray(ciphertext);
          if (ciphertext.length % 16 !== 0) {
            throw new Error("invalid ciphertext size (must be multiple of 16 bytes)");
          }
          var plaintext = createArray(ciphertext.length);
          var block = createArray(16);
          for (var i = 0; i < ciphertext.length; i += 16) {
            copyArray(ciphertext, block, 0, i, i + 16);
            block = this._aes.decrypt(block);
            copyArray(block, plaintext, i);
          }
          return plaintext;
        };
        var ModeOfOperationCBC = function(key, iv) {
          if (!(this instanceof ModeOfOperationCBC)) {
            throw Error("AES must be instanitated with `new`");
          }
          this.description = "Cipher Block Chaining";
          this.name = "cbc";
          if (!iv) {
            iv = createArray(16);
          } else if (iv.length != 16) {
            throw new Error("invalid initialation vector size (must be 16 bytes)");
          }
          this._lastCipherblock = coerceArray(iv, true);
          this._aes = new AES(key);
        };
        ModeOfOperationCBC.prototype.encrypt = function(plaintext) {
          plaintext = coerceArray(plaintext);
          if (plaintext.length % 16 !== 0) {
            throw new Error("invalid plaintext size (must be multiple of 16 bytes)");
          }
          var ciphertext = createArray(plaintext.length);
          var block = createArray(16);
          for (var i = 0; i < plaintext.length; i += 16) {
            copyArray(plaintext, block, 0, i, i + 16);
            for (var j = 0; j < 16; j++) {
              block[j] ^= this._lastCipherblock[j];
            }
            this._lastCipherblock = this._aes.encrypt(block);
            copyArray(this._lastCipherblock, ciphertext, i);
          }
          return ciphertext;
        };
        ModeOfOperationCBC.prototype.decrypt = function(ciphertext) {
          ciphertext = coerceArray(ciphertext);
          if (ciphertext.length % 16 !== 0) {
            throw new Error("invalid ciphertext size (must be multiple of 16 bytes)");
          }
          var plaintext = createArray(ciphertext.length);
          var block = createArray(16);
          for (var i = 0; i < ciphertext.length; i += 16) {
            copyArray(ciphertext, block, 0, i, i + 16);
            block = this._aes.decrypt(block);
            for (var j = 0; j < 16; j++) {
              plaintext[i + j] = block[j] ^ this._lastCipherblock[j];
            }
            copyArray(ciphertext, this._lastCipherblock, 0, i, i + 16);
          }
          return plaintext;
        };
        var ModeOfOperationCFB = function(key, iv, segmentSize) {
          if (!(this instanceof ModeOfOperationCFB)) {
            throw Error("AES must be instanitated with `new`");
          }
          this.description = "Cipher Feedback";
          this.name = "cfb";
          if (!iv) {
            iv = createArray(16);
          } else if (iv.length != 16) {
            throw new Error("invalid initialation vector size (must be 16 size)");
          }
          if (!segmentSize) {
            segmentSize = 1;
          }
          this.segmentSize = segmentSize;
          this._shiftRegister = coerceArray(iv, true);
          this._aes = new AES(key);
        };
        ModeOfOperationCFB.prototype.encrypt = function(plaintext) {
          if (plaintext.length % this.segmentSize != 0) {
            throw new Error("invalid plaintext size (must be segmentSize bytes)");
          }
          var encrypted = coerceArray(plaintext, true);
          var xorSegment;
          for (var i = 0; i < encrypted.length; i += this.segmentSize) {
            xorSegment = this._aes.encrypt(this._shiftRegister);
            for (var j = 0; j < this.segmentSize; j++) {
              encrypted[i + j] ^= xorSegment[j];
            }
            copyArray(this._shiftRegister, this._shiftRegister, 0, this.segmentSize);
            copyArray(encrypted, this._shiftRegister, 16 - this.segmentSize, i, i + this.segmentSize);
          }
          return encrypted;
        };
        ModeOfOperationCFB.prototype.decrypt = function(ciphertext) {
          if (ciphertext.length % this.segmentSize != 0) {
            throw new Error("invalid ciphertext size (must be segmentSize bytes)");
          }
          var plaintext = coerceArray(ciphertext, true);
          var xorSegment;
          for (var i = 0; i < plaintext.length; i += this.segmentSize) {
            xorSegment = this._aes.encrypt(this._shiftRegister);
            for (var j = 0; j < this.segmentSize; j++) {
              plaintext[i + j] ^= xorSegment[j];
            }
            copyArray(this._shiftRegister, this._shiftRegister, 0, this.segmentSize);
            copyArray(ciphertext, this._shiftRegister, 16 - this.segmentSize, i, i + this.segmentSize);
          }
          return plaintext;
        };
        var ModeOfOperationOFB = function(key, iv) {
          if (!(this instanceof ModeOfOperationOFB)) {
            throw Error("AES must be instanitated with `new`");
          }
          this.description = "Output Feedback";
          this.name = "ofb";
          if (!iv) {
            iv = createArray(16);
          } else if (iv.length != 16) {
            throw new Error("invalid initialation vector size (must be 16 bytes)");
          }
          this._lastPrecipher = coerceArray(iv, true);
          this._lastPrecipherIndex = 16;
          this._aes = new AES(key);
        };
        ModeOfOperationOFB.prototype.encrypt = function(plaintext) {
          var encrypted = coerceArray(plaintext, true);
          for (var i = 0; i < encrypted.length; i++) {
            if (this._lastPrecipherIndex === 16) {
              this._lastPrecipher = this._aes.encrypt(this._lastPrecipher);
              this._lastPrecipherIndex = 0;
            }
            encrypted[i] ^= this._lastPrecipher[this._lastPrecipherIndex++];
          }
          return encrypted;
        };
        ModeOfOperationOFB.prototype.decrypt = ModeOfOperationOFB.prototype.encrypt;
        var Counter = function(initialValue) {
          if (!(this instanceof Counter)) {
            throw Error("Counter must be instanitated with `new`");
          }
          if (initialValue !== 0 && !initialValue) {
            initialValue = 1;
          }
          if (typeof initialValue === "number") {
            this._counter = createArray(16);
            this.setValue(initialValue);
          } else {
            this.setBytes(initialValue);
          }
        };
        Counter.prototype.setValue = function(value) {
          if (typeof value !== "number" || parseInt(value) != value) {
            throw new Error("invalid counter value (must be an integer)");
          }
          if (value > Number.MAX_SAFE_INTEGER) {
            throw new Error("integer value out of safe range");
          }
          for (var index = 15; index >= 0; --index) {
            this._counter[index] = value % 256;
            value = parseInt(value / 256);
          }
        };
        Counter.prototype.setBytes = function(bytes) {
          bytes = coerceArray(bytes, true);
          if (bytes.length != 16) {
            throw new Error("invalid counter bytes size (must be 16 bytes)");
          }
          this._counter = bytes;
        };
        Counter.prototype.increment = function() {
          for (var i = 15; i >= 0; i--) {
            if (this._counter[i] === 255) {
              this._counter[i] = 0;
            } else {
              this._counter[i]++;
              break;
            }
          }
        };
        var ModeOfOperationCTR = function(key, counter) {
          if (!(this instanceof ModeOfOperationCTR)) {
            throw Error("AES must be instanitated with `new`");
          }
          this.description = "Counter";
          this.name = "ctr";
          if (!(counter instanceof Counter)) {
            counter = new Counter(counter);
          }
          this._counter = counter;
          this._remainingCounter = null;
          this._remainingCounterIndex = 16;
          this._aes = new AES(key);
        };
        ModeOfOperationCTR.prototype.encrypt = function(plaintext) {
          var encrypted = coerceArray(plaintext, true);
          for (var i = 0; i < encrypted.length; i++) {
            if (this._remainingCounterIndex === 16) {
              this._remainingCounter = this._aes.encrypt(this._counter._counter);
              this._remainingCounterIndex = 0;
              this._counter.increment();
            }
            encrypted[i] ^= this._remainingCounter[this._remainingCounterIndex++];
          }
          return encrypted;
        };
        ModeOfOperationCTR.prototype.decrypt = ModeOfOperationCTR.prototype.encrypt;
        function pkcs7pad(data) {
          data = coerceArray(data, true);
          var padder = 16 - data.length % 16;
          var result = createArray(data.length + padder);
          copyArray(data, result);
          for (var i = data.length; i < result.length; i++) {
            result[i] = padder;
          }
          return result;
        }
        function pkcs7strip(data) {
          data = coerceArray(data, true);
          if (data.length < 16) {
            throw new Error("PKCS#7 invalid length");
          }
          var padder = data[data.length - 1];
          if (padder > 16) {
            throw new Error("PKCS#7 padding byte out of range");
          }
          var length = data.length - padder;
          for (var i = 0; i < padder; i++) {
            if (data[length + i] !== padder) {
              throw new Error("PKCS#7 invalid padding byte");
            }
          }
          var result = createArray(length);
          copyArray(data, result, 0, 0, length);
          return result;
        }
        var aesjs = {
          AES,
          Counter,
          ModeOfOperation: {
            ecb: ModeOfOperationECB,
            cbc: ModeOfOperationCBC,
            cfb: ModeOfOperationCFB,
            ofb: ModeOfOperationOFB,
            ctr: ModeOfOperationCTR
          },
          utils: {
            hex: convertHex,
            utf8: convertUtf8
          },
          padding: {
            pkcs7: {
              pad: pkcs7pad,
              strip: pkcs7strip
            }
          },
          _arrayTest: {
            coerceArray,
            createArray,
            copyArray
          }
        };
        if (typeof exports !== "undefined") {
          module.exports = aesjs;
        } else if (typeof define === "function" && define.amd) {
          define([], function() {
            return aesjs;
          });
        } else {
          if (root.aesjs) {
            aesjs._aesjs = root.aesjs;
          }
          root.aesjs = aesjs;
        }
      })(exports);
    }
  });

  // extension/shim/crypto.js
  var require_crypto = __commonJS({
    "extension/shim/crypto.js"(exports, module) {
      "use strict";
      init_buffer_global();
      init_process_global();
      var aesjs = require_aes_js();
      function toBytes(data, inputEnc) {
        if (Buffer2.isBuffer(data)) return new Uint8Array(data);
        if (data instanceof Uint8Array) return data;
        if (data instanceof ArrayBuffer) return new Uint8Array(data);
        return aesjs.utils.utf8.toBytes(String(data ?? ""));
      }
      function createCipheriv(algo, key, iv) {
        const keyBytes = toBytes(key);
        const ivBytes = toBytes(iv);
        const chunks = [];
        const isCbc = /cbc/i.test(String(algo || ""));
        return {
          update(data) {
            if (data !== void 0 && data !== null && data !== "") chunks.push(toBytes(data));
            return Buffer2.alloc(0);
          },
          final() {
            let all = chunks.length ? chunks.reduce((a, b) => {
              const out = new Uint8Array(a.length + b.length);
              out.set(a, 0);
              out.set(b, a.length);
              return out;
            }, new Uint8Array(0)) : new Uint8Array(0);
            if (isCbc) {
              all = aesjs.padding.pkcs7.pad(all);
              const cbc = new aesjs.ModeOfOperation.cbc(keyBytes, ivBytes);
              return Buffer2.from(cbc.encrypt(all));
            }
            const ecb = new aesjs.ModeOfOperation.ecb(keyBytes);
            return Buffer2.from(ecb.encrypt(all));
          }
        };
      }
      function createDecipheriv(algo, key, iv) {
        const keyBytes = toBytes(key);
        const ivBytes = toBytes(iv);
        const chunks = [];
        const isCbc = /cbc/i.test(String(algo || ""));
        return {
          update(data) {
            if (data !== void 0 && data !== null && data !== "") chunks.push(toBytes(data));
            return Buffer2.alloc(0);
          },
          final() {
            const all = chunks.length ? chunks.reduce((a, b) => {
              const out = new Uint8Array(a.length + b.length);
              out.set(a, 0);
              out.set(b, a.length);
              return out;
            }, new Uint8Array(0)) : new Uint8Array(0);
            let plain;
            if (isCbc) {
              const cbc = new aesjs.ModeOfOperation.cbc(keyBytes, ivBytes);
              plain = cbc.decrypt(all);
              plain = aesjs.padding.pkcs7.unpad(plain);
            } else {
              plain = new aesjs.ModeOfOperation.ecb(keyBytes).decrypt(all);
            }
            return Buffer2.from(plain);
          }
        };
      }
      module.exports = { createCipheriv, createDecipheriv };
    }
  });

  // lib/site/hustoj.js
  var require_hustoj = __commonJS({
    "lib/site/hustoj.js"(exports, module) {
      "use strict";
      init_buffer_global();
      init_process_global();
      module.exports = {
        name: "hustoj",
        version: 1,
        endpoints: {
          submit: "/submit.php",
          submitAjax: "/submit.php?ajax",
          status: "/status.php",
          statusAjax: "/status-ajax.php?solution_id=",
          statusAjaxRun: "/status-ajax.php?tr=1&solution_id=",
          ceInfo: "/ceinfo.php?sid=",
          problem: "/problem.php",
          contest: "/contest.php",
          problemset: "/problemset.php",
          submitPage: "/submitpage.php",
          login: "/login.php"
        },
        selectors: {
          // 官方 errtxt 容器优先，回退第一个 <pre>
          cePre: /<pre[^>]*\bid=['"]errtxt['"][^>]*>([\s\S]*?)<\/pre>/i,
          ceFallback: /<pre[^>]*>([\s\S]*?)<\/pre>/i,
          // status.php：隐藏 span 上的 result 属性（判决码）
          resultAttr: /result=['"]?(-?\d+)['"]?/i,
          // 列表页里的题目/作业链接（从 href 抓 id）
          contestCid: /contest\.php\?cid=(\d+)/i,
          problemPid: /problem\.php\?id=(\d+)/i
        },
        // 登录/验证码/会话（桌面版浏览器登录用）
        auth: {
          cookieName: "PHPSESSID",
          loginPaths: ["/login.php", "/loginpage.php"],
          vcodePaths: ["/vcode.php"]
        },
        // 表单字段名（提交 / Test Run 共用）
        fields: {
          cid: "cid",
          pid: "pid",
          publicId: "id",
          lang: "language",
          source: "source",
          vcode: "vcode",
          csrf: "csrf",
          aceKey: "ace_key",
          inputText: "input_text",
          out: "out",
          userId: "user_id",
          top: "top",
          page: "page"
        },
        // 站点未启用校验/抓不到隐藏字段时的回落值
        defaults: { vcode: "9999", csrf: "xxxx", inputText: "x", out: "y" },
        // 判决码（下标 = result 属性值；HUSTOJ 口径）
        verdicts: [
          "\u7B49\u5F85",
          "\u7B49\u5F85\u91CD\u5224",
          "\u7F16\u8BD1\u4E2D",
          "\u8FD0\u884C\u5E76\u8BC4\u5224",
          "\u6B63\u786E",
          "\u683C\u5F0F\u9519\u8BEF",
          "\u7B54\u6848\u9519\u8BEF",
          "\u65F6\u95F4\u8D85\u9650",
          "\u5185\u5B58\u8D85\u9650",
          "\u8F93\u51FA\u8D85\u9650",
          "\u8FD0\u884C\u9519\u8BEF",
          "\u7F16\u8BD1\u9519\u8BEF",
          "\u7F16\u8BD1\u6210\u529F",
          "\u8FD0\u884C\u5B8C\u6210"
        ],
        codes: { AC: 4 },
        finalResults: [4, 5, 6, 7, 8, 9, 10, 11],
        // 站点文案/判据（页面里的固定说法）
        text: {
          notInvited: /not invited/i,
          problemDisabled: /题目当前不可用|题目已被?禁用|该题目已停止|题目不可用|Problem\s*(?:is\s*)?(?:currently\s*)?[Uu]navailable|Problem\s*[Dd]isabled/i,
          contestPassword: /<input[^>]*type=['"]?password/i,
          contestPasswordHint: /密码\s*[:：]/,
          contestForm: /<form[^>]*contest\.php/i
        },
        limits: { cooldownMs: 5200 }
      };
    }
  });

  // lib/site/index.js
  var require_site = __commonJS({
    "lib/site/index.js"(exports, module) {
      "use strict";
      init_buffer_global();
      init_process_global();
      var hustoj = require_hustoj();
      var SITES = /* @__PURE__ */ new Map();
      function register(site) {
        if (!site || !site.name) throw new Error("\u7AD9\u70B9\u63CF\u8FF0\u7B26\u7F3A\u5C11 name");
        SITES.set(site.name, site);
        return site;
      }
      register(hustoj);
      function getSite(name) {
        const key = String(name || "hustoj");
        return SITES.get(key) || SITES.get("hustoj");
      }
      module.exports = { getSite, register, DEFAULT_SITE: hustoj, sites: SITES };
    }
  });

  // lib/llm.js
  var require_llm = __commonJS({
    "lib/llm.js"(exports, module) {
      "use strict";
      init_buffer_global();
      init_process_global();
      var http = require_http();
      var https = require_https();
      var { getSite } = require_site();
      var SITE = getSite();
      var sleep = (ms) => new Promise((r) => setTimeout(r, ms));
      function extractCode(text) {
        if (!text) return "";
        const s = String(text).replace(/\r\n/g, "\n");
        const fences = [...s.matchAll(/```[ \t]*([A-Za-z0-9_+-]*)[ \t]*\n([\s\S]*?)```/g)];
        if (fences.length) {
          const cpp = fences.filter((f) => /^(c|cpp|c\+\+|cc|cxx|cpp14|cpp17)$/i.test(f[1]));
          const pick = (cpp.length ? cpp : fences).reduce((a, b) => b[2].length > a[2].length ? b : a);
          return pick[2].replace(/^\n+|\n+$/g, "");
        }
        if (/#include|int\s+main\s*\(|using\s+namespace/.test(s)) return s.trim();
        return s.trim();
      }
      function guessLanguage(text, fallback) {
        const m = String(text || "").match(/```[ \t]*([A-Za-z0-9_+-]*)/);
        return m && m[1] ? m[1] : fallback;
      }
      var LlmClient = class {
        constructor({ baseUrl, apiKey, model, timeoutMs = 18e4, retry: retry2 = 2, temperature = 0.2, maxTokens = 8192, thinking = false, reasoningEffort = "low", extraHeaders = {}, includeUsage = true }) {
          this.baseUrl = String(baseUrl || "").replace(/\/+$/, "");
          this.apiKey = apiKey || "";
          this.model = model || "";
          this.timeoutMs = timeoutMs;
          this.retry = retry2;
          this.temperature = temperature;
          this.maxTokens = maxTokens;
          this.thinking = !!thinking;
          this.reasoningEffort = reasoningEffort || "low";
          this.extraHeaders = extraHeaders;
          this.includeUsage = includeUsage;
        }
        get endpoint() {
          const b = this.baseUrl;
          if (/\/chat\/completions$/.test(b)) return b;
          if (/\/v\d+$/.test(b)) return `${b}/chat/completions`;
          return `${b}/v1/chat/completions`;
        }
        /**
         * 多轮历史（审计点名的短板之一：以前每次都是全新单次调用，模型看不到「第 1 版 CE、
         * 第 2 版 WA，别再走老路」）。history 为 [{role:'user'|'assistant', content}]，
         * 插在 system 与本轮 user 之间。硬截断防上下文爆炸：
         * · 最多留最近 12 条（与 runBatch 调用方的 slice(-12) 对齐，以前是 8，会丢中间轮次）；
         * · 每条截到 20000 字符（以前 6000 —— 上一版代码超长被腰斩，模型看到半截代码没法"对着错的改"）；
         * · 总预算 80000 字符：超了从最老的开始丢，保住最近几轮完整上下文
         *   （128K 上下文下，最坏 12×20000 也不会撑爆，预算只是兜底）。
         */
        buildBody({ system, user, history, temperature, maxTokens, stream, includeUsage }) {
          const raw = Array.isArray(history) ? history : [];
          let trimmed = raw.filter((m) => m && (m.role === "user" || m.role === "assistant") && m.content).slice(-12).map((m) => ({ role: m.role, content: String(m.content).slice(0, 2e4) }));
          const totalChars = () => trimmed.reduce((s, m) => s + m.content.length, 0);
          while (trimmed.length > 1 && totalChars() > 8e4) trimmed = trimmed.slice(1);
          const messages = [];
          if (system) messages.push({ role: "system", content: system });
          messages.push(...trimmed);
          messages.push({ role: "user", content: user });
          const body = {
            model: this.model,
            messages,
            temperature: temperature === void 0 ? this.temperature : temperature,
            stream: !!stream
          };
          const wantUsage = includeUsage === void 0 ? this.includeUsage : includeUsage;
          if (stream && wantUsage) body.stream_options = { include_usage: true };
          const mt = maxTokens === void 0 ? this.maxTokens : maxTokens;
          if (mt) body.max_tokens = mt;
          if (/deepseek\.com/i.test(this.baseUrl || "")) {
            body.thinking = { type: this.thinking ? "enabled" : "disabled" };
            if (this.thinking) body.reasoning_effort = this.reasoningEffort;
          } else if (/bigmodel\.cn/i.test(this.baseUrl || "")) {
            const m = String(this.model || "").toLowerCase();
            if (/glm-(4\.[5-9]|[5-9]\.)/.test(m)) {
              if (this.thinking) {
                body.thinking = { type: "enabled" };
                if (/glm-5\.[2-9]|glm-[6-9]\./.test(m)) body.reasoning_effort = this.reasoningEffort;
              } else if (!/glm-4\.7|glm-5\.3/.test(m)) {
                body.thinking = { type: "disabled" };
              }
            }
          }
          return body;
        }
        /** 一次性取回完整回答（stream=false），便于 CLI 与单元测试 */
        async chat(opts = {}) {
          const body = JSON.stringify(this.buildBody(Object.assign({}, opts, { stream: false })));
          const headers = Object.assign({
            "Content-Type": "application/json",
            Accept: "application/json"
          }, this.apiKey ? { Authorization: `Bearer ${this.apiKey}` } : {}, this.extraHeaders);
          const u = new URL(this.endpoint);
          const mod = u.protocol === "https:" ? https : http;
          const payload = Buffer2.from(body, "utf8");
          const once = () => new Promise((resolve) => {
            const r = mod.request({
              hostname: u.hostname,
              port: u.port || (u.protocol === "https:" ? 443 : 80),
              path: u.pathname + u.search,
              method: "POST",
              headers: Object.assign({}, headers, { "Content-Length": payload.length })
            }, (res) => {
              const chunks = [];
              res.on("data", (c) => chunks.push(c));
              res.on("end", () => resolve({
                status: res.statusCode,
                headers: res.headers,
                body: Buffer2.concat(chunks).toString("utf8")
              }));
            });
            r.on("error", (e) => resolve({ status: 0, headers: {}, body: "", error: e.message }));
            r.setTimeout(this.timeoutMs, () => r.destroy(new Error(`\u5927\u6A21\u578B\u8BF7\u6C42\u8D85\u65F6(${this.timeoutMs}ms)`)));
            r.write(payload);
            r.end();
          });
          let last = { status: 0, body: "", error: "unknown" };
          const tries = Math.max(1, this.retry + 1);
          for (let i = 1; i <= tries; i++) {
            last = await once();
            if (last.status === 200) break;
            if (last.status >= 400 && last.status < 500) break;
            if (i < tries) await sleep(700 * i);
          }
          if (last.status !== 200) {
            let hint = "";
            try {
              const j = JSON.parse(last.body);
              hint = j.error && (j.error.message || j.error.code) || "";
            } catch {
              hint = String(last.body || "").slice(0, 300);
            }
            const err = new Error(
              last.status === 0 ? `\u65E0\u6CD5\u8FDE\u63A5\u5927\u6A21\u578B\u63A5\u53E3\uFF1A${last.error}` : last.status === 401 ? `\u5927\u6A21\u578B\u9274\u6743\u5931\u8D25(401)\uFF1AAPI Key \u4E0D\u5BF9\u6216\u672A\u586B\u3002${hint}` : last.status === 404 ? `\u5927\u6A21\u578B\u63A5\u53E3 404\uFF1Abase_url \u6216\u6A21\u578B\u540D\u4E0D\u5BF9\u3002endpoint=${this.endpoint} ${hint}` : last.status === 429 ? `\u5927\u6A21\u578B\u9650\u6D41(429)\uFF1A\u7A0D\u540E\u91CD\u8BD5\u6216\u964D\u5E76\u53D1\u3002${hint}` : `\u5927\u6A21\u578B\u8FD4\u56DE HTTP ${last.status}\uFF1A${hint}`
            );
            err.status = last.status;
            throw err;
          }
          let json;
          try {
            json = JSON.parse(last.body);
          } catch (e) {
            throw new Error(`\u5927\u6A21\u578B\u8FD4\u56DE\u7684\u4E0D\u662F JSON\uFF08\u524D 200 \u5B57\u7B26\uFF09\uFF1A${String(last.body).slice(0, 200)}`);
          }
          const choice = json.choices && json.choices[0] || {};
          const msg = choice.message || {};
          let text = msg.content || choice.text || "";
          let viaReasoning = false;
          if (!String(text).trim() && msg.reasoning_content) {
            text = msg.reasoning_content;
            viaReasoning = true;
          }
          return {
            text: String(text),
            code: extractCode(text),
            language: guessLanguage(text, ""),
            usage: json.usage || null,
            finishReason: choice.finish_reason || null,
            viaReasoning,
            empty: !String(text).trim(),
            raw: json
          };
        }
        /** 流式（stream=true）：边出边回调，界面能看到思路 */
        async chatStream(opts = {}, onDelta = () => {
        }) {
          const body = JSON.stringify(this.buildBody(Object.assign({}, opts, { stream: true })));
          const headers = Object.assign({
            "Content-Type": "application/json",
            Accept: "text/event-stream"
          }, this.apiKey ? { Authorization: `Bearer ${this.apiKey}` } : {}, this.extraHeaders);
          const u = new URL(this.endpoint);
          const mod = u.protocol === "https:" ? https : http;
          const payload = Buffer2.from(body, "utf8");
          return new Promise((resolve, reject) => {
            const r = mod.request({
              hostname: u.hostname,
              port: u.port || (u.protocol === "https:" ? 443 : 80),
              path: u.pathname + u.search,
              method: "POST",
              headers: Object.assign({}, headers, { "Content-Length": payload.length })
            }, (res) => {
              if (res.statusCode !== 200) {
                const chunks = [];
                res.on("data", (c) => chunks.push(c));
                res.on("end", () => {
                  let hint = "";
                  try {
                    hint = JSON.parse(Buffer2.concat(chunks).toString("utf8")).error?.message || "";
                  } catch {
                  }
                  reject(new Error(`\u5927\u6A21\u578B\u8FD4\u56DE HTTP ${res.statusCode}${hint ? `\uFF1A${hint}` : ""}`));
                });
                return;
              }
              let buf = "";
              let text = "";
              let reasoning = "";
              let usage = null;
              let finishReason = null;
              res.on("data", (chunk) => {
                buf += chunk.toString("utf8");
                let idx;
                while ((idx = buf.indexOf("\n")) >= 0) {
                  const line = buf.slice(0, idx).trim();
                  buf = buf.slice(idx + 1);
                  if (!line || !line.startsWith("data:")) continue;
                  const data = line.slice(5).trim();
                  if (data === "[DONE]") continue;
                  try {
                    const j = JSON.parse(data);
                    const d = j.choices && j.choices[0];
                    const delta = d && d.delta || {};
                    const piece = delta.content || d && d.text || "";
                    if (piece) {
                      text += piece;
                      onDelta(piece, text);
                    }
                    if (delta.reasoning_content) reasoning += delta.reasoning_content;
                    if (d && d.finish_reason) finishReason = d.finish_reason;
                    if (j.usage) usage = j.usage;
                  } catch {
                  }
                }
              });
              res.on("end", () => {
                let viaReasoning = false;
                if (!text.trim() && reasoning.trim()) {
                  text = reasoning;
                  viaReasoning = true;
                }
                resolve({
                  text,
                  code: extractCode(text),
                  language: guessLanguage(text, ""),
                  usage,
                  finishReason,
                  viaReasoning,
                  empty: !text.trim()
                });
              });
            });
            r.on("error", (e) => reject(new Error(`\u65E0\u6CD5\u8FDE\u63A5\u5927\u6A21\u578B\u63A5\u53E3\uFF1A${e.message}`)));
            r.setTimeout(this.timeoutMs, () => r.destroy(new Error(`\u5927\u6A21\u578B\u8BF7\u6C42\u8D85\u65F6(${this.timeoutMs}ms)`)));
            r.write(payload);
            r.end();
          });
        }
      };
      var DEFAULT_SYSTEM = [
        "\u4F60\u662F\u7ADE\u8D5B\u7A0B\u5E8F\u8BBE\u8BA1\u52A9\u624B\u3002\u7528\u6237\u4F1A\u7ED9\u4F60\u4E00\u9053\u9898\u7684\u9898\u9762\uFF0C\u4F60\u8981\u7ED9\u51FA\u80FD\u901A\u8FC7\u5168\u90E8\u6D4B\u8BD5\u70B9\u7684\u5B8C\u6574\u7A0B\u5E8F\u3002",
        "\u8981\u6C42\uFF1A",
        "1. \u53EA\u8F93\u51FA\u4E00\u4E2A ```cpp \u4EE3\u7801\u5757\uFF0C\u5757\u5185\u662F\u5B8C\u6574\u53EF\u7F16\u8BD1\u7684 C++ \u6E90\u7801\uFF08\u542B\u5FC5\u8981\u7684 #include\uFF09\uFF0C\u4E0D\u8981\u8F93\u51FA\u89E3\u91CA\u6587\u5B57\u3002",
        "2. \u5FC5\u987B\u4E25\u683C\u6309\u9898\u9762\u7684\u8F93\u5165\u8F93\u51FA\u683C\u5F0F\u8BFB\u5199\uFF0C\u6CE8\u610F\u591A\u7EC4\u6570\u636E\u3001\u6570\u636E\u8303\u56F4\u4E0E\u8FB9\u754C\u60C5\u51B5\u3002",
        "3. \u4E0D\u8981\u5199\u4EFB\u4F55\u4F5C\u5F0A\u624B\u6BB5\uFF08\u8BFB\u5199\u6587\u4EF6\u3001\u7CFB\u7EDF\u8C03\u7528\u3001\u7F51\u7EDC\u3001\u8BD5\u56FE\u8BFB\u53D6\u6D4B\u8BD5\u6570\u636E\u6216\u7B54\u6848\uFF09\u3002",
        "4. \u4F18\u5148\u4FDD\u8BC1\u6B63\u786E\u6027\uFF1B\u6570\u636E\u91CF\u5927\u65F6\u518D\u8003\u8651\u6548\u7387\uFF08\u5FC5\u8981\u65F6\u7528\u5FEB\u8BFB\u5FEB\u5199\u3001long long\uFF09\u3002"
      ].join("\n");
      function markerTokenOfLine(line) {
        const t = String(line || "").trim();
        if (!t) return null;
        let tok = "";
        let m = t.match(/^(\/\/\s*[!-~]{2,60})$/);
        if (m) tok = m[1].replace(/\s+$/, "");
        if (!tok) {
          m = t.match(/^(\/\*\s*[!-~]{2,60}?\s*\*\/)$/);
          if (m) tok = m[1];
        }
        if (!tok) return null;
        const inner = tok.replace(/^\/\/\s*/, "").replace(/^\/\*\s*/, "").replace(/\s*\*\/$/, "").trim();
        if (!inner || !/[A-Za-z]/.test(inner)) return null;
        if (!/\d/.test(inner) && !/(pdsu|todo|fill|blank|begin|end|mark|here|insert|input|output)/i.test(inner)) return null;
        return tok;
      }
      function markerStem(inner) {
        const m = String(inner || "").match(/^(.*?)(\d+)$/);
        return m ? m[1] : "";
      }
      function markerInner(tok) {
        return String(tok || "").replace(/^\/\/\s*/, "").replace(/^\/\*\s*/, "").replace(/\s*\*\/$/, "").trim();
      }
      var SAMPLE_STOP_RE = /^\s*(?:样例\s*输入\s*\d|样例\s*输出\s*\d|样例说明|提示|代码填空|提交说明|数据范围|输入格式|输出格式|$)/;
      function extractSamples(statement) {
        const s = String(statement || "").replace(/\r\n?/g, "\n");
        if (!s) return null;
        const lines = s.split("\n");
        const idxOf = (re) => lines.findIndex((l) => re.test(l));
        const iIn = idxOf(/^\s*样例\s*输入\s*1?\s*[:：]?\s*$/);
        if (iIn < 0) return null;
        const iOut = lines.findIndex((l, i) => i > iIn && /^\s*样例\s*输出\s*1?\s*[:：]?\s*$/.test(l));
        if (iOut < 0) return null;
        const grab = (from, to) => {
          const out = [];
          for (let i = from + 1; i < to; i++) {
            if (SAMPLE_STOP_RE.test(lines[i]) && out.length) break;
            out.push(lines[i]);
          }
          while (out.length && !out[0].trim()) out.shift();
          while (out.length && !out[out.length - 1].trim()) out.pop();
          return out.join("\n");
        };
        const input = grab(iIn, iOut);
        const output = grab(iOut, Math.min(lines.length, iOut + 60));
        if (!input.trim() || !output.trim()) return null;
        if (input.length > 2e3 || output.length > 2e3) return null;
        return { input, output };
      }
      function renderSampleBlock(statement) {
        const sm = extractSamples(statement);
        if (!sm) return "";
        return [
          "",
          "===== \u6837\u4F8B\uFF08\u63D0\u4EA4\u524D\u5FC5\u987B\u9010\u884C\u6838\u5BF9\uFF09=====",
          "\u6837\u4F8B\u8F93\u5165\uFF1A",
          sm.input,
          "---",
          "\u6837\u4F8B\u8F93\u51FA\uFF1A",
          sm.output,
          "---",
          '\u8981\u6C42\uFF1A\u628A\u4F60\u5199\u7684\u4EE3\u7801\u6309\u4E0A\u9762"\u6837\u4F8B\u8F93\u5165"\u5B9E\u9645\u8DD1\u4E00\u904D\uFF0C\u8F93\u51FA\u5FC5\u987B\u4E0E"\u6837\u4F8B\u8F93\u51FA"**\u9010\u5B57\u7B26\u4E00\u81F4**\uFF1A',
          '  \xB7 \u987A\u5E8F\u8981\u7167\u9898\u9762\uFF08\u82E5\u9898\u9762\u5199"\u6309 ASCII \u7801\u4ECE\u5C0F\u5230\u5927"\uFF0C\u90A3\u662F 0-9(48-57) \u5728 A-Z(65-90) \u4E4B\u524D\uFF0C\u4E0D\u662F\u5148\u5B57\u6BCD\u540E\u6570\u5B57\uFF09\uFF1B',
          "  \xB7 \u5927\u5C0F\u5199\u3001\u534A\u89D2/\u5168\u89D2\u5192\u53F7\u3001\u7A7A\u683C\u3001\u5206\u9694\u7B26\u3001\u6BCF\u884C\u6362\u884C\u4F4D\u7F6E\u90FD\u4E0D\u80FD\u53D8\uFF1B",
          "  \xB7 \u591A\u7EC4\u6570\u636E\u7684\u9898\uFF0C\u8981\u6309\u8F93\u5165\u987A\u5E8F\u4E00\u7EC4\u4E00\u7EC4\u5730\u8F93\u51FA\u3002",
          "\u5BF9\u4E0D\u4E0A\u5C31\u6539\uFF0C\u522B\u4EA4\u3002"
        ].join("\n");
      }
      function composeFullProgram(template, parts, proto) {
        let out = String(template || "");
        if (!out.trim() || !parts || !parts.size) return out;
        const render = (n) => proto && typeof proto.render === "function" ? proto.render(n) : `//pdsu-c${n}`;
        const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
        const keys = [...parts.keys()].map(Number).filter((n) => Number.isFinite(n)).sort((a, b) => a - b);
        let pos = 0;
        for (const k of keys) {
          const mk = render(k);
          if (!mk) continue;
          const re = new RegExp(`${esc(mk)}[\\s\\S]*?${esc(mk)}`, "g");
          re.lastIndex = pos;
          const m = re.exec(out);
          if (!m) continue;
          const filled = `${mk}
${String(parts.get(String(k)) || "").trim()}
${mk}`;
          out = out.slice(0, m.index) + filled + out.slice(m.index + m[0].length);
          pos = m.index + filled.length;
        }
        return out;
      }
      function normalizeSampleOutput(s) {
        return String(s || "").replace(/\r\n?/g, "\n").split("\n").map((l) => l.replace(/[ \t]+$/, "")).join("\n").replace(/\n+$/, "");
      }
      function extractRunOutput(text) {
        let t = String(text || "").trim();
        const fence = t.match(/```[a-zA-Z0-9+]*\n([\s\S]*?)```/);
        if (fence) t = fence[1];
        t = t.replace(/^\s*(?:程序输出|输出|output)\s*[:：]\s*/i, "");
        return normalizeSampleOutput(t);
      }
      var SAMPLE_CHECK_SYSTEM = [
        "\u4F60\u662F\u4E00\u4E2A\u4E25\u683C\u7684 C++ \u7A0B\u5E8F\u6267\u884C\u5668\uFF0C\u53EA\u505A\u4E00\u4EF6\u4E8B\uFF1A\u5982\u5B9E\u62A5\u544A\u7ED9\u5B9A\u7A0B\u5E8F\u5728\u7ED9\u5B9A\u8F93\u5165\u4E0B\u4F1A\u6253\u5370\u4EC0\u4E48\u3002",
        "",
        "\u89C4\u5219\uFF1A",
        '1. \u9010\u884C\u6309 C++ \u8BED\u4E49\u771F\u5B9E\u6267\u884C\uFF1A\u5148\u628A\u53D8\u91CF\u521D\u503C\u5199\u51FA\u6765\uFF0C\u518D\u4E00\u6B65\u6B65\u66F4\u65B0\uFF0C\u4E0D\u8981\u51ED"\u8FD9\u9898\u5E94\u8BE5\u662F\u600E\u6837"\u53BB\u731C\uFF1B',
        "2. \u7279\u522B\u6CE8\u610F\u6570\u7EC4/\u961F\u5217/\u6808\u7684\u4E0B\u6807\uFF1A\u67D0\u4E2A\u4F4D\u7F6E\u4ECE\u6CA1\u88AB\u5199\u8FC7\u65F6\uFF0C\u5B83\u7684\u503C\u662F\u672A\u5B9A\u4E49\u7684\uFF08\u4E0D\u8981\u5F53\u6210 0 \u53BB\u7528\uFF09\uFF1B",
        "3. \u8F93\u51FA\u5FC5\u987B**\u9010\u5B57\u7B26**\u8FD8\u539F printf/cout \u7684\u7ED3\u679C\uFF1A\u7A7A\u683C\u3001\u6362\u884C\u3001\u5927\u5C0F\u5199\u3001\u6807\u70B9\u90FD\u8981\u5BF9\uFF1B",
        '4. \u53EA\u8F93\u51FA\u7A0B\u5E8F\u6253\u5370\u7684\u5185\u5BB9\u672C\u8EAB\uFF0C\u4E0D\u8981\u89E3\u91CA\u3001\u4E0D\u8981\u4EE3\u7801\u5757\u3001\u4E0D\u8981\u52A0"\u8F93\u51FA\uFF1A"\u8FD9\u6837\u7684\u524D\u7F00\uFF1B',
        "5. \u5982\u679C\u7A0B\u5E8F\u6CA1\u6709\u4EFB\u4F55\u8F93\u51FA\uFF0C\u5C31\u56DE\u4E00\u4E2A\u7A7A\u884C\u3002"
      ].join("\n");
      function buildSampleCheckPrompt({ code, sample, language = "C++" }) {
        return [
          `\u4E0B\u9762\u662F\u4E00\u4EFD\u5B8C\u6574\u7684 ${language} \u7A0B\u5E8F\uFF0C\u4EE5\u53CA\u4E00\u6BB5\u6807\u51C6\u8F93\u5165\u3002`,
          "",
          "===== \u5B8C\u6574\u7A0B\u5E8F =====",
          "```",
          String(code || "").trim(),
          "```",
          "===== \u6807\u51C6\u8F93\u5165 =====",
          sample && sample.input ? sample.input : "",
          "",
          "===== \u8BF7\u56DE\u7B54 =====",
          "\u8FD9\u6BB5\u7A0B\u5E8F\u5728\u7ED9\u5B9A\u8F93\u5165\u4E0B\uFF0C\u5C4F\u5E55\u4E0A\u4F1A\u6253\u5370\u51FA\u4EC0\u4E48\uFF1F\u53EA\u8F93\u51FA\u6253\u5370\u7684\u5185\u5BB9\u672C\u8EAB\u3002"
        ].join("\n");
      }
      function detectFillProtocol(statement, opts = {}) {
        const s = String(statement || "");
        const none = { style: "none", token: "", pattern: "", blanks: 0, tokens: [], declared: "", render: (n) => `//pdsu-c${n}` };
        if (!s) return none;
        const pairsMode = !!opts.pairs;
        let declared = "";
        const declRes = [
          /已经更新为\s*[`'"]?([^\s，。；、,;：:"'`<>]{2,80})[`'"]?\s*类型/,
          /提交格式\s*[：:]\s*[`'"]?([^\s，。；、,;：:"'`<>]{2,80})/,
          /按\s*[`'"]?([^\s，。；、,;：:"'`<>]{2,80})\s*格式提交/,
          /(?:标记|标记符|占位符)\s*[为是]\s*[`'"]?([^\s，。；、,;：:"'`<>]{2,80})/
        ];
        for (const re of declRes) {
          const m = s.match(re);
          if (m && m[1]) {
            declared = m[1].trim();
            break;
          }
        }
        const counts = /* @__PURE__ */ new Map();
        const order = [];
        const add = (tok) => {
          if (!counts.has(tok)) order.push(tok);
          counts.set(tok, (counts.get(tok) || 0) + 1);
        };
        for (const ln of s.split(/\r?\n/)) {
          const tok = markerTokenOfLine(ln);
          if (tok) add(tok);
        }
        if (!order.length) {
          const re = /\/\/\s*([A-Za-z][!-~]{1,59})|\/\*\s*([A-Za-z][!-~]{1,59}?)\s*\*\//g;
          let m;
          while (m = re.exec(s)) {
            const inner2 = (m[1] || m[2] || "").trim();
            if (!/\d/.test(inner2) && !/(pdsu|todo|fill|blank|begin|end|mark|here|insert|input|output)/i.test(inner2)) continue;
            add(m[0].startsWith("/*") ? `/*${inner2}*/` : `//${inner2}`);
          }
        }
        let family = "";
        if (declared) {
          const dStem = markerStem(markerInner(declared));
          for (const tok of order) {
            if (dStem && markerStem(markerInner(tok)) === dStem) {
              family = tok;
              break;
            }
          }
          if (!family) family = markerTokenOfLine(declared) || "";
        }
        if (!family) {
          const byStem = /* @__PURE__ */ new Map();
          for (const tok of order) {
            const ti = markerInner(tok);
            const stem2 = markerStem(ti);
            if (!stem2 || stem2 === ti) continue;
            const key = (tok.startsWith("/*") ? "/*" : "//") + stem2;
            if (!byStem.has(key)) byStem.set(key, []);
            byStem.get(key).push(tok);
          }
          for (const toks of byStem.values()) {
            if (new Set(toks).size >= 2) {
              family = toks[0];
              break;
            }
          }
          if (!family) {
            let best = 0;
            for (const tok of order) {
              const c = counts.get(tok) || 0;
              if (c >= 2 && c > best) {
                best = c;
                family = tok;
              }
            }
          }
          if (!family) family = order.find((t) => /(pdsu|fill|blank|mark|here|insert|input|output|begin|end)/i.test(t)) || order[0] || "";
        }
        if (!family) return none;
        const sample = family;
        const inner = markerInner(sample);
        const stem = markerStem(inner);
        const hasNum = !!stem && stem !== inner;
        const isBlock = sample.startsWith("/*");
        const open = isBlock ? "/*" : "//";
        const close = isBlock ? "*/" : "";
        const pattern = hasNum ? `${open}${stem}%d${close}` : sample;
        const nums = /* @__PURE__ */ new Set();
        let sameCount = 0;
        for (const tok of order) {
          const ti = markerInner(tok);
          const c = counts.get(tok) || 0;
          if (hasNum) {
            if (markerStem(ti) !== stem) continue;
            sameCount += c;
            const n = parseInt(ti.slice(stem.length), 10);
            if (n > 0) nums.add(n);
          } else if (tok === sample) {
            sameCount += c;
          }
        }
        let fixed = false;
        let blanks = 0;
        if (hasNum) {
          if (nums.size > 1) blanks = Math.max(...nums);
          else if (pairsMode && sameCount >= 2 && sameCount % 2 === 0) {
            blanks = sameCount / 2;
            fixed = true;
          } else blanks = nums.size ? Math.max(...nums) : 0;
        } else {
          blanks = Math.max(1, Math.round(sameCount / 2));
          fixed = true;
        }
        if (!blanks && declared) {
          const dt = markerTokenOfLine(declared);
          if (dt) {
            return { style: "marker", token: dt, pattern: dt, blanks: 1, tokens: [dt], declared, render: () => dt };
          }
        }
        if (!blanks) return none;
        const render = fixed ? () => sample : (n) => pattern.includes("%d") ? pattern.replace(/%d/g, String(n)) : pattern;
        const tokens = fixed ? [sample] : hasNum ? [...nums].sort((a, b) => a - b).map(render) : [sample];
        return { style: "marker", token: sample, pattern, blanks, tokens, declared, fixedPair: fixed, render };
      }
      var STRONG_FILL_RE = new RegExp([
        "\u7EC4\u5408\u63D0\u4EA4",
        "\u4EE3\u7801\u586B\u7A7A",
        "\u586B\u7A7A\\s*\u4EE3\u7801",
        "(?:\u4EC5|\u53EA)(?:\u9700|\u9700\u8981|\u8981)?\u63D0\u4EA4[^\u3002\uFF1B\\n]{0,15}\u586B\u7A7A",
        "(?:\u53EA|\u4EC5)(?:\u9700|\u9700\u8981|\u8981)?(?:\u586B\u5199|\u586B\u5165|\u586B)[^\u3002\uFF1B\\n]{0,12}(?:\u7A7A\u4F4D|\u7A7A\u767D|\u7A7A\u7F3A|\u6807\u8BB0)",
        "\u4E0D\u8981(?:\u628A)?(?:\u6240\u6709|\u5168\u90E8|\u6574\u4E2A|\u6574\u4EFD)[^\u3002\uFF1B\\n]{0,12}\u63D0\u4EA4",
        "\u4E0D\u8981(?:\u63D0\u4EA4|\u4EA4)(?:\u5B8C\u6574|\u6574\u4EFD|\u6574\u4E2A|\u5168\u90E8)",
        "(?:\u5B8C\u6574|\u6574\u4EFD|\u6574\u4E2A)(?:\u7684)?(?:\u7A0B\u5E8F|\u4EE3\u7801)[^\u3002\uFF1B\\n]{0,8}(?:\u4E0D\u8981|\u522B)[^\u3002\uFF1B\\n]{0,6}\u63D0\u4EA4",
        "\u5DF2\u7ECF\u66F4\u65B0\u4E3A\\s*[`'\"]?[/\\*]"
        // 「已经更新为 //xxx 类型」
      ].join("|"), "i");
      function strongFillHint(statement) {
        return STRONG_FILL_RE.test(String(statement || ""));
      }
      function extractSubmitHint(statement) {
        const lines = String(statement || "").split(/\r?\n/);
        const out = [];
        for (const ln of lines) {
          const t = ln.trim();
          if (!t || t.length > 200) continue;
          if (!/(组合提交|代码填空|填空|提交|交付|更新为|形如此类|不要把)/.test(t)) continue;
          if (/^(?:输入|输出|样例|数据范围|提示|来源|时间|内存|限制)/.test(t)) continue;
          out.push(t);
          if (out.length >= 8) break;
        }
        return out;
      }
      function detectFillTask(statement) {
        const s = String(statement || "");
        if (!s) return { fill: false, reasons: [], blanks: 0, protocol: detectFillProtocol("") };
        const reasons = [];
        const proto = detectFillProtocol(s);
        const mb = proto.blanks;
        if (mb > 0) reasons.push(`\u9898\u9762\u5E26\u586B\u7A7A\u6807\u8BB0\uFF08${proto.token}\uFF0C${mb} \u4E2A\u7A7A\u4F4D\uFF09`);
        const strong = strongFillHint(s);
        if (strong) {
          reasons.push("\u9898\u9762\u660E\u786E\u8981\u6C42\u53EA\u63D0\u4EA4\u4EE3\u7801\u586B\u7A7A\uFF08\u4E0D\u8981\u628A\u6574\u4EFD\u7A0B\u5E8F\u4EA4\u4E0A\u53BB\uFF09");
        } else if (/组合提交|代码填空|填空[^]{0,6}题|补充代码|补全代码|完成下列|将下面|空白处/i.test(s)) {
          reasons.push("\u9898\u9762\u547D\u4E2D\u586B\u7A7A\u5173\u952E\u8BCD");
        }
        const underscore = (s.match(/_{4,}/g) || []).length;
        const boxed = (s.match(/[>\uFF1F]\s*[\uff3f_]{2,}/g) || []).length;
        if (underscore) reasons.push(`\u53D1\u73B0 ${underscore} \u5904\u8FDE\u7EED\u4E0B\u5212\u7EBF`);
        if (boxed) reasons.push(`\u53D1\u73B0 ${boxed} \u5904\u65B9\u6846\u7A7A\u4F4D`);
        const placeholder = countPlaceholderComments(s);
        if (placeholder) reasons.push(`\u53D1\u73B0 ${placeholder} \u5904\u5360\u4F4D\u6CE8\u91CA`);
        const blanks = Math.max(mb, underscore, boxed, 0) || (reasons.length ? 1 : 0);
        const fill = mb > 0 || strong || reasons.length >= 2 && (underscore || boxed || placeholder);
        return { fill, reasons, blanks, markerBlanks: mb, strong, protocol: proto };
      }
      function countStatementBlanks(statement) {
        const s = String(statement || "");
        const proto = detectFillProtocol(s);
        if (proto.blanks > 0) return proto.blanks;
        const underscore = (s.match(/_{4,}/g) || []).length;
        const boxed = (s.match(/[>\uFF1F]\s*[\uff3f_]{2,}/g) || []).length;
        const ph = countPlaceholderComments(s);
        return Math.max(underscore, boxed, ph);
      }
      function countPlaceholderComments(s) {
        return (s.match(/\/\*[ \t]*(?:\.{3}|…|\?\?|TODO|FIXME|待填|此处|填空|____)[ \t]*\*\//gi) || []).length + (s.match(/\/\*[ \t]*[ \t]*\*\//g) || []).length + (s.match(/\/\*[ \t]*\?\*\//g) || []).length;
      }
      function parseFillAnswer(text, blankCount = 1, template = "") {
        const s = String(text || "").replace(/\r\n/g, "\n");
        const out = /* @__PURE__ */ new Map();
        const pats = [
          /^\s*(?:\/\/|\/\*|\/\*\s*)\s*[><]{1,2}\s*c(\d+)\s*(?:\*\/)?\s*$/m
        ];
        void pats;
        const tagRe = /^\s*(?:\/\/|\/\*)\s*[><]+\s*c(\d+)\s*(?:\*\/)?\s*$/m;
        const lines = s.split("\n");
        for (let i = 0; i < lines.length; i++) {
          const m = lines[i].match(tagRe);
          if (!m) continue;
          const n = m[1];
          for (let j = i + 1; j < lines.length; j++) {
            if (lines[j].match(new RegExp(`^\\s*(?:\\/\\/|\\/\\*)\\s*[<]+\\s*c${n}\\s*(?:\\*/)?\\s*$`, "m"))) {
              out.set(n, lines.slice(i + 1, j).join("\n").replace(/^\s+|\s+$/g, ""));
              i = j;
              break;
            }
          }
        }
        if (out.size) return { parts: out, ok: true };
        {
          const pairs = markerPairs(s);
          if (pairs.length) {
            const tplBodies = String(template || "") ? new Set(markerPairs(template).map((p) => squash(p.body))) : null;
            const parts = /* @__PURE__ */ new Map();
            const dropped = [];
            pairs.forEach((p, idx) => {
              const body = String(p.body || "").replace(/^\s+|\s+$/g, "");
              if (!body) {
                dropped.push(idx + 1);
                return;
              }
              if (/#\s*include|int\s+main\s*\(|using\s+namespace/.test(body)) {
                dropped.push(idx + 1);
                return;
              }
              if (tplBodies && tplBodies.has(squash(body))) {
                dropped.push(idx + 1);
                return;
              }
              parts.set(String(parts.size + 1), body);
            });
            if (parts.size) return { parts, ok: true, dropped, paired: pairs.length };
          }
        }
        const fences = [...s.matchAll(/```[ \t]*c?(\d+)[ \t]*\n([\s\S]*?)```/g)].filter(
          (m) => /^\d+$/.test(m[1]) && parseInt(m[1], 10) >= 1 && parseInt(m[1], 10) <= 9
        );
        if (fences.length) {
          for (const f of fences) out.set(f[1], f[2].replace(/^\n+|\n+$/g, "").replace(/^\s+|\s+$/g, ""));
          return { parts: out, ok: true };
        }
        if (blankCount > 1 && !out.size) {
          const blocks = [...s.matchAll(/```[ \t]*[A-Za-z0-9_+-]*[ \t]*\n([\s\S]*?)```/g)].map((m) => m[1].replace(/^\n+|\n+$/g, "").trim()).filter(Boolean);
          const whole = blocks.filter((b) => /^\s*#\s*include|int\s+main\s*\(|using\s+namespace/.test(b));
          const wholeOnly = blocks.length === 1 && whole.length === 1;
          if (blocks.length === blankCount && !wholeOnly && whole.length === 0) {
            blocks.forEach((b, i) => out.set(String(i + 1), b));
            return { parts: out, ok: true, via: "fence-blocks" };
          }
        }
        if (blankCount > 1) return { parts: out, ok: false, error: "\u6A21\u578B\u6CA1\u6309\u7A7A\u4F4D\u683C\u5F0F\u8F93\u51FA\uFF1A\u65E2\u6CA1\u6709\u6210\u5BF9\u7684\u7AD9\u70B9\u6807\u8BB0\uFF0C\u4E5F\u6CA1\u6709 // >>>cN \u7247\u6BB5" };
        const code = extractCode(s) || s.trim();
        if (/^\s*#\s*include|int\s+main\s*\(/.test(code)) {
          return { parts: out, ok: false, error: "\u6A21\u578B\u4EA4\u7684\u662F\u5B8C\u6574\u7A0B\u5E8F\uFF08\u542B #include/main\uFF09\uFF0C\u4E0D\u80FD\u5F53\u7A7A\u4F4D\u5185\u5BB9\u63D0\u4EA4" };
        }
        if (/(?:^|\n)\s*(?:\/\/|\/\*)\s*[\w.-]*-c\d+\s*(?:\*\/)?\s*(?=\n|$)/.test(code)) {
          return { parts: out, ok: false, error: "\u6A21\u578B\u53EA\u8F93\u51FA\u4E86\u7A7A\u6807\u8BB0\u5BF9\uFF08\u6807\u8BB0\u4E4B\u95F4\u6CA1\u6709\u586B\u4EFB\u4F55\u4EE3\u7801\uFF09\uFF0C\u8BF7\u628A\u8BE5\u7A7A\u4F4D\u7684\u4EE3\u7801\u5199\u5728\u6807\u8BB0\u5BF9\u4E4B\u95F4" };
        }
        out.set("1", code);
        return { parts: out, ok: true };
      }
      function squash(s) {
        return String(s || "").replace(/\s+/g, "");
      }
      function markerPairs(text) {
        const lines = String(text || "").replace(/\r\n/g, "\n").split("\n");
        const stack = [];
        const out = [];
        for (let i = 0; i < lines.length; i++) {
          const tok = markerTokenOfLine(lines[i]);
          if (!tok) continue;
          if (stack.length && stack[stack.length - 1].tok === tok) {
            const open = stack.pop();
            out.push({ tok, open: open.i, close: i, body: lines.slice(open.i + 1, i).join("\n") });
          } else {
            stack.push({ tok, i });
          }
        }
        return out;
      }
      function looksLikeTemplatePart(code) {
        return /#\s*include|int\s+main\s*\(|using\s+namespace/.test(String(code || ""));
      }
      function stripMarkerLines(code) {
        return String(code || "").split(/\r?\n/).filter((ln) => !/^[ \t]*(?:\/\/|\/\*)[ \t]*[\w.-]*-c\d+[ \t]*(?:\*\/)?[ \t]*$/.test(ln)).join("\n").replace(/^\n+/, "").replace(/\s+$/, "");
      }
      var FUNC_HEAD_RE = /^[ \t]*(?!if\b|else\b|for\b|while\b|switch\b|case\b|catch\b|do\b)[ \t]*(?:[A-Za-z_]\w*(?:\s*[*&]+)?\s+)+(?:[A-Za-z_]\w*)\s*\([^;{}()]*\)\s*\{/;
      var FUNC_HEAD_LINE_RE = /^[ \t]*(?!if\b|else\b|for\b|while\b|switch\b|case\b|catch\b|do\b|return\b|struct\b|class\b|union\b|enum\b)[ \t]*(?:[A-Za-z_]\w*(?:::\w+)*(?:\s*[*&]+)?\s+)+([A-Za-z_]\w*)\s*\([^;{}]*\)\s*$/;
      function betweenBraces(text) {
        const open = String(text).indexOf("{");
        if (open < 0) return "";
        let depth = 0;
        for (let k = open; k < text.length; k++) {
          if (text[k] === "{") depth++;
          else if (text[k] === "}" && --depth === 0) return text.slice(open + 1, k);
        }
        return text.slice(open + 1);
      }
      function stripFunctionShells(code) {
        const lines = String(code || "").replace(/\r\n/g, "\n").split("\n");
        const kept = [];
        let i = 0;
        const isFuncHead = (k) => !FUNC_HEAD_CTRL_RE.test(lines[k]) && (FUNC_HEAD_RE.test(lines[k]) || FUNC_HEAD_LINE_RE.test(lines[k]) && /^[ \t]*\{/.test(lines[k + 1] || ""));
        while (i < lines.length) {
          if (!isFuncHead(i)) {
            kept.push(lines[i]);
            i++;
            continue;
          }
          let depth = 1, j = i, buf = [];
          while (j < lines.length && depth > 0) {
            buf.push(lines[j]);
            depth += (lines[j].match(/{/g) || []).length - (lines[j].match(/}/g) || []).length;
            j++;
          }
          const inner = betweenBraces(buf.join("\n")).replace(/^\s+|\s+$/g, "");
          kept.push(inner || buf.join("\n"));
          i = j;
        }
        return kept.join("\n").replace(/^\s+|\s+$/g, "");
      }
      var FUNC_DECL_RE = /^[ \t]*(?!if\b|else\b|for\b|while\b|switch\b|case\b|catch\b|do\b|return\b|sizeof\b)(?:[A-Za-z_]\w*(?:::\w+)*(?:\s*[*&]+)?\s+)+([A-Za-z_]\w*)\s*\([^;{}]*\)\s*\{?[ \t]*(?:\/\/[^\n]*|\/\*[\s\S]*?\*\/)?[ \t]*$/;
      var FUNC_HEAD_CTRL_RE = /^[ \t]*(?:if|else|for|while|switch|case|catch|do|return|sizeof|new|delete)\b/;
      function funcNameOf(line) {
        const s = String(line || "");
        if (!s.trim()) return "";
        if (FUNC_HEAD_CTRL_RE.test(s)) return "";
        const m = s.match(FUNC_DECL_RE) || s.match(/^[ \t]*(?!if\b|else\b|for\b|while\b|switch\b|case\b|catch\b|do\b|return\b)(?:[A-Za-z_]\w*(?:::\w+)*(?:\s*[*&]+)?\s+)+([A-Za-z_]\w*)\s*\([^;{}]*\)\s*\{[ \t]*(?:\/\/[^\n]*)?[ \t]*$/);
        return m ? m[1] : "";
      }
      function defNameFromBody(body) {
        const head = String(body || "").split("{")[0];
        const m = head.match(/\b([A-Za-z_]\w*)\s*\([^)]*\)\s*$/);
        return m && !NOT_A_FUNC_DEF.has(m[1]) ? m[1] : "";
      }
      function collectFuncNames(code) {
        const out = /* @__PURE__ */ new Set();
        for (const ln of String(code || "").split(/\r?\n/)) {
          const n = funcNameOf(ln) || defNameFromBody(ln);
          if (n) out.add(n);
        }
        return out;
      }
      var NOT_A_FUNC_DEF = /* @__PURE__ */ new Set([
        "if",
        "else",
        "for",
        "while",
        "switch",
        "case",
        "catch",
        "do",
        "return",
        "sizeof",
        "new",
        "delete",
        // ★ 2026-12-02 实录（D 题 DFS）：`(int)(x)` 强制转换 / `sizeof(int)` 里的 int 被
        //   undefinedCalls 当成「调用了但没定义的函数」——关键字永远不可能被"定义"，
        //   5 轮必然全灭。基本类型关键字全部进白名单。
        "int",
        "char",
        "short",
        "long",
        "float",
        "double",
        "void",
        "bool",
        "unsigned",
        "signed",
        "wchar_t",
        "auto",
        "size_t",
        "true",
        "false",
        "nullptr",
        "NULL",
        "typedef",
        "struct",
        "union",
        "enum",
        "const",
        "static",
        "printf",
        "scanf",
        "puts",
        "gets",
        "putchar",
        "getchar",
        "fgets",
        "fputs",
        "sprintf",
        "sscanf",
        "snprintf",
        "strlen",
        "strcpy",
        "strncpy",
        "strcat",
        "strncat",
        "strcmp",
        "strncmp",
        "strstr",
        "strchr",
        "strrchr",
        "strrev",
        "memset",
        "memcpy",
        "memmove",
        "memset_s",
        "atoi",
        "atol",
        "atof",
        "itoa",
        "ltoa",
        "abs",
        "labs",
        "strtod",
        "strtof",
        "strtol",
        "strtoul",
        "strtoll",
        "isdigit",
        "isalpha",
        "isspace",
        "isupper",
        "islower",
        "ispunct",
        "toupper",
        "tolower",
        "malloc",
        "calloc",
        "realloc",
        "free",
        "exit",
        "qsort",
        "bsearch",
        "rand",
        "srand",
        "time",
        "clock",
        "fopen",
        "fclose",
        "fread",
        "fwrite",
        "fseek",
        "ftell",
        "rewind",
        "sqrt",
        "pow",
        "fabs",
        "floor",
        "ceil",
        "log",
        "log10",
        "exp",
        "sin",
        "cos",
        "tan",
        "round",
        "asin",
        "acos",
        "atan",
        "atan2",
        "fmod",
        "sinh",
        "cosh",
        "tanh",
        "sort",
        "reverse",
        "swap",
        "max",
        "min",
        "push_back",
        "pop_back",
        "emplace_back",
        "insert",
        "erase",
        "begin",
        "end",
        "size",
        "length",
        "empty",
        "clear",
        "resize",
        "reserve",
        "substr",
        "c_str",
        "data",
        "push",
        "pop",
        "front",
        "back",
        "top",
        "at",
        "find",
        "count",
        "accumulate",
        "lower_bound",
        "upper_bound",
        "binary_search",
        "fill",
        "copy",
        "unique",
        "read",
        "write",
        "open",
        "close",
        "flush",
        "sync",
        "tie",
        "getline",
        "ignore",
        "peek",
        "precision",
        "width",
        "setf",
        "unsetf",
        "get",
        "make_pair",
        "setw",
        "setprecision",
        "fixed",
        "setiosflags",
        "to_string",
        "stoi",
        "stol",
        "stod"
      ]);
      function collectMacroNames(code) {
        const out = /* @__PURE__ */ new Set();
        for (const m of String(code || "").matchAll(/^[ \t]*#\s*define\s+([A-Za-z_]\w*)/gm)) out.add(m[1]);
        return out;
      }
      function collectTypeNames(code) {
        const s = String(code || "");
        const out = /* @__PURE__ */ new Set();
        if (!s.trim()) return out;
        let m;
        const reDecl = /\b(?:struct|class|union|enum)\s+([A-Za-z_]\w*)/g;
        while (m = reDecl.exec(s)) out.add(m[1]);
        const reAlias = /\}\s*([^;{}()]*?)\s*;/g;
        while (m = reAlias.exec(s)) {
          for (const part of m[1].split(",")) {
            const id = part.trim().replace(/^\*+\s*/, "");
            if (/^[A-Za-z_]\w*$/.test(id)) out.add(id);
          }
        }
        return out;
      }
      function undefinedCalls(template) {
        const tpl = String(template || "");
        if (!tpl.trim()) return [];
        const defined = collectFuncNames(tpl);
        const types = collectTypeNames(tpl);
        const macros = collectMacroNames(tpl);
        const need = /* @__PURE__ */ new Set();
        const re = /\b([A-Za-z_]\w*)\s*\(/g;
        let m;
        while (m = re.exec(tpl)) {
          const name = m[1];
          if (name === "main") continue;
          if (NOT_A_FUNC_DEF.has(name) || defined.has(name)) continue;
          if (types.has(name)) continue;
          if (macros.has(name)) continue;
          if (/\bnew\s*$/.test(tpl.slice(Math.max(0, m.index - 4), m.index))) continue;
          need.add(name);
        }
        return [...need];
      }
      function missingFuncDefs(template, code) {
        const need = undefinedCalls(template);
        if (!need.length) return [];
        const got = collectFuncNames(code);
        return need.filter((n) => !got.has(n));
      }
      function buildFillSubmission(parts, proto, template) {
        const ns = [...parts.keys()].map(Number).sort((a, b) => a - b);
        const chunks = [];
        const seen = [];
        const keptDefs = [];
        const defined = collectFuncNames(template || "");
        const hasTpl = !!String(template || "").trim();
        const render = (n) => proto && typeof proto.render === "function" ? proto.render(n) : `//pdsu-c${n}`;
        for (const n of ns) {
          let body = String(parts.get(String(n)) || "").replace(/\s+$/, "");
          const stripped = stripMarkerLines(body);
          if (stripped !== body) body = stripped;
          if (!body.trim()) {
            seen.push(`c${n}`);
            continue;
          }
          for (let k = 0; k < 3; k++) {
            const shelled = stripFunctionShells(body);
            if (shelled === body.trim()) break;
            const fn = funcNameOf(body.split(/\r?\n/).find((l) => funcNameOf(l)) || "") || defNameFromBody(body);
            if (fn && hasTpl && !defined.has(fn)) {
              keptDefs.push({ blank: `c${n}`, func: fn });
              body = body.trim();
              break;
            }
            body = shelled;
          }
          if (!body) continue;
          if (looksLikeTemplatePart(body)) {
            seen.push(`c${n}`);
            continue;
          }
          const mk = render(n);
          chunks.push(`${mk}
${body}
${mk}`);
        }
        return {
          source: chunks.join("\n"),
          dropped: seen,
          keptDefinitions: keptDefs,
          marker: proto && proto.token || "//pdsu-cN"
        };
      }
      function buildFillUserPrompt({ statement, label, pid, cid, base, language = "C++", extra = "", template = "" }) {
        const parts = [];
        const proto = detectFillProtocol(statement || "");
        const blanks = proto.blanks;
        const mk = (n) => proto && typeof proto.render === "function" ? proto.render(n) : `//pdsu-c${n}`;
        const fixedPair = !!proto.fixedPair;
        parts.push(`\u9898\u76EE\uFF1A${label || ""}\uFF08cid=${cid}, pid=${pid}\uFF09`);
        if (base) parts.push(`\u6765\u6E90\uFF1A${base}${SITE.endpoints.problem}?cid=${cid}&pid=${pid}`);
        parts.push("\u9898\u578B\uFF1A**\u4EE3\u7801\u586B\u7A7A\uFF08\u7EC4\u5408\u63D0\u4EA4\uFF09**\u3002\u8FD9\u9053\u9898\u53EA\u6536\u7A7A\u4F4D\u91CC\u7684\u4EE3\u7801\uFF0C\u4EA4\u6574\u4EFD\u7A0B\u5E8F\u4E00\u5B9A\u5224\u9519\u3002");
        parts.push("");
        const hints = extractSubmitHint(statement);
        if (hints.length) {
          parts.push("===== \u9898\u9762\u91CC\u5BF9\u63D0\u4EA4\u5185\u5BB9\u7684\u786C\u6027\u8981\u6C42\uFF08\u539F\u6587\uFF0C\u5FC5\u987B\u9010\u6761\u7167\u505A\uFF09=====");
          for (const h of hints) parts.push("  " + h);
          parts.push("\u2192 \u5F52\u7EB3\u6210\u4E00\u53E5\uFF1A\u53EA\u63D0\u4EA4\u7A7A\u4F4D\u91CC\u7684\u4EE3\u7801\uFF0C**\u4E0D\u8981\u628A\u6574\u4EFD\u7A0B\u5E8F/\u6A21\u677F\u539F\u6709\u7684\u4EE3\u7801\u4E00\u8D77\u4EA4\u4E0A\u6765**\u3002");
          parts.push("");
        }
        parts.push("===== \u9898\u9762\u539F\u6587 =====");
        parts.push(statement || "(\u6CA1\u6709\u53D6\u5230\u9898\u9762\uFF0C\u8BF7\u6839\u636E\u9898\u53F7\u4E0E\u5E38\u89C1\u9898\u578B\u63A8\u65AD\u7A7A\u4F4D)");
        parts.push("");
        const tpl = String(template || "").trim();
        if (tpl && tpl !== String(statement || "").trim()) {
          parts.push("===== \u670D\u52A1\u7AEF\u771F\u6B63\u62FC\u88C5\u7528\u7684\u6A21\u677F\uFF08\u586B\u7A7A\u4F4D\u7F6E\u4EE5\u8FD9\u4EFD\u4E3A\u51C6\uFF09=====");
          parts.push("```cpp");
          parts.push(tpl);
          parts.push("```");
          parts.push("\u6807\u8BB0\u4E4B\u5916\u7684\u6BCF\u4E00\u884C\u90FD\u662F\u6A21\u677F**\u5DF2\u6709**\u7684\u4EE3\u7801\uFF1A\u4E00\u4E2A\u5B57\u90FD\u4E0D\u8981\u6284\u8FDB\u4F60\u7684\u7B54\u6848\u91CC\uFF0C\u4F60\u53EA\u8865\u6807\u8BB0\u4E4B\u95F4\u3002");
          parts.push("");
        }
        parts.push("===== \u4F60\u7684\u4EA7\u51FA\u683C\u5F0F\uFF08\u4E25\u683C\u9075\u5B88\uFF09=====");
        parts.push(blanks > 0 ? `\u9898\u9762\u6A21\u677F\u91CC\u5DF2\u7ECF\u7528 \`${proto.token}\` \u8FD9\u7C7B\u6807\u8BB0\u6807\u51FA\u4E86 ${blanks} \u4E2A\u7A7A\u4F4D${fixedPair ? `\uFF08\u540C\u4E00\u79CD\u6807\u8BB0\uFF0C\u6210\u5BF9\u51FA\u73B0\uFF0C\u5171 ${blanks} \u5BF9\uFF09` : ""}\uFF0C\u8BF7\u6309\u5B83\u4EEC\u7684\u51FA\u73B0\u987A\u5E8F\u9010\u4E2A\u7ED9\u51FA\uFF1A` : "\u8BF7\u53EA\u586B\u9898\u9762\u6A21\u677F\u91CC\u5B9E\u9645\u6807\u51FA\u7684\u7A7A\u4F4D\uFF08\u5360\u4F4D\u6CE8\u91CA / \u8FDE\u7EED\u4E0B\u5212\u7EBF / \u65B9\u6846\uFF09\uFF0C\u6309\u51FA\u73B0\u987A\u5E8F\u4ECE c1 \u5F00\u59CB\u7F16\u53F7\uFF1A");
        parts.push("\u53EA\u8F93\u51FA\u6BCF\u4E2A\u7A7A\u4F4D\u91CC\u5E94\u8BE5\u586B\u7684**\u4EE3\u7801\u7247\u6BB5**\uFF08\u8BED\u53E5\uFF0C\u6216\u8BE5\u7A7A\u4F4D\u8981\u6C42\u7684\u6574\u4E2A\u51FD\u6570\u5B9A\u4E49\uFF09\uFF1A");
        parts.push("  \xB7 \u4E0D\u8981\u5199 #include\u3001using namespace\u3001int main() \u2014\u2014 \u6A21\u677F\u91CC\u5DF2\u7ECF\u6709\u4E86\uFF1B");
        parts.push("  \xB7 \u6A21\u677F\u91CC\u5DF2\u7ECF\u6709\u7B7E\u540D\u7684\u51FD\u6570\uFF0C\u4E0D\u8981\u518D\u6284\u4E00\u904D\u7B7E\u540D\uFF1B");
        parts.push("  \xB7 \u6BCF\u4E2A\u7A7A\u4F4D\u7528**\u9898\u9762\u91CC\u7684\u771F\u5B9E\u6807\u8BB0**\u5305\u8D77\u6765\uFF1A\u6807\u8BB0 \u2192 \u4EE3\u7801 \u2192 \u540C\u4E00\u4E2A\u6807\u8BB0\uFF1B");
        if (blanks > 0) {
          parts.push("    \u7167\u4E0B\u9762\u8FD9\u4E2A\u6837\u5B50\u8F93\u51FA\uFF08\u8FD9\u5C31\u662F\u672C\u9898\u7684\u771F\u5B9E\u6807\u8BB0\uFF0C\u4E0D\u8981\u81EA\u5DF1\u53E6\u9020\u6807\u8BB0\uFF09\uFF1A");
          parts.push(`      ${mk(1)}`);
          parts.push("      \u8FD9\u91CC\u653E\u7B2C 1 \u4E2A\u7A7A\u4F4D\u7684\u4EE3\u7801");
          parts.push(`      ${mk(1)}`);
          if (blanks > 1) {
            parts.push(`      ${mk(fixedPair ? 1 : 2)}`);
            parts.push(`      \u8FD9\u91CC\u653E\u7B2C 2 \u4E2A\u7A7A\u4F4D\u7684\u4EE3\u7801`);
            parts.push(`      ${mk(fixedPair ? 1 : 2)}`);
          }
          if (fixedPair) {
            parts.push(`    \u2605 \u672C\u9898\u6240\u6709\u7A7A\u4F4D\u90FD\u7528\u540C\u4E00\u5BF9 \`${proto.token}\`\uFF0C${blanks > 2 ? `\u4E00\u5171\u8981\u8FDE\u5199 ${blanks} \u6BB5\uFF08\u7B2C 3 \u6BB5\u5230\u7B2C ${blanks} \u6BB5\u540C\u6837\u5904\u7406\uFF09` : "\u6309\u987A\u5E8F\u8FDE\u5199\u5373\u53EF"}\u3002`);
          }
        } else {
          parts.push("    \u6CA1\u6709\u8BC6\u522B\u5230\u6807\u8BB0\u65F6\uFF0C\u7528\u6210\u5BF9\u6807\u8BB0\u4ECE c1 \u5F00\u59CB\u7F16\u53F7\uFF1A");
          parts.push("      // >>> c1");
          parts.push("      \u8FD9\u91CC\u653E\u7A7A\u4F4D1\u7684\u4EE3\u7801");
          parts.push("      // <<< c1");
        }
        parts.push("");
        parts.push("\u6BCF\u4E2A\u7A7A\u4F4D\u8F93\u51FA**\u4E00\u884C\u6216\u591A\u6761\u5B8C\u6574\u8BED\u53E5**\uFF08\u4EE5\u5206\u53F7\u7ED3\u5C3E\uFF09\uFF0C\u4FDD\u8BC1\u62FC\u56DE\u6A21\u677F\u540E\u80FD\u7F16\u8BD1\u901A\u8FC7\u3002");
        parts.push(`\u7EDD\u5BF9\u4E0D\u8981\u591A\u586B\u3001\u5C11\u586B\u6216\u8DF3\u53F7\uFF1A${blanks > 0 ? `\u9898\u9762\u6709 ${blanks} \u4E2A\u7A7A\u4F4D\u5C31\u53EA\u8F93\u51FA ${blanks} \u6BB5` : "\u9898\u9762\u6709\u51E0\u4E2A\u7A7A\u4F4D\u5C31\u53EA\u8F93\u51FA\u51E0\u6BB5"}\u3002`);
        parts.push("");
        parts.push("===== \u5148\u5224\u65AD\uFF1A\u8FD9\u4E2A\u7A7A\u4F4D\u8BE5\u586B\u300C\u8BED\u53E5\u300D\u8FD8\u662F\u300C\u6574\u4E2A\u51FD\u6570\u300D=====");
        parts.push("\u9010\u4E2A\u770B\u7A7A\u4F4D\u7D27\u90BB\u7684\u4E0A\u4E0B\u6587\uFF0C\u4E24\u79CD\u60C5\u51B5\u5904\u7406\u65B9\u5F0F\u4E0D\u540C\uFF1A");
        parts.push("  A) \u7A7A\u4F4D\u5939\u5728\u67D0\u4E2A\u51FD\u6570\u7684 `{ }` \u5185\u90E8 \u2192 \u53EA\u5199\u8BED\u53E5\uFF08\u4E0D\u8981\u5199\u51FD\u6570\u5934\u3001\u4E0D\u8981\u5199\u5927\u62EC\u53F7\u5305\u4F4F\u6574\u51FD\u6570\uFF09\uFF1B");
        parts.push("  B) \u7A7A\u4F4D\u5728**\u5168\u5C40\u4F5C\u7528\u57DF**\uFF08\u5B83\u524D\u9762\u662F\u4E00\u4E2A\u5B8C\u6574\u51FD\u6570\u7684\u7ED3\u675F `}`\uFF0C\u540E\u9762\u662F\u53E6\u4E00\u4E2A\u51FD\u6570\u6216 main\uFF09\u2192");
        parts.push("     \u8FD9\u8BF4\u660E\u6A21\u677F\u6545\u610F\u7559\u7A7A\u7684\u662F\u4E00\u6574\u4E2A\u51FD\u6570\uFF0C\u4F60\u5FC5\u987B\u5199\u51FA**\u5B8C\u6574\u5B9A\u4E49**\uFF1A\u8FD4\u56DE\u7C7B\u578B + \u51FD\u6570\u540D + \u53C2\u6570\u8868 + `{ ... }`\u3002");
        parts.push("     \u5224\u636E\uFF1A\u6A21\u677F\u91CC\uFF08\u6216 main \u91CC\uFF09**\u8C03\u7528\u4E86\u67D0\u4E2A\u51FD\u6570\uFF0C\u4F46\u6574\u4EFD\u6A21\u677F\u90FD\u6CA1\u5B9A\u4E49\u5B83** \u2014\u2014 \u90A3\u4E2A\u51FD\u6570\u5C31\u662F\u7A7A\u4F4D\u8981\u8865\u7684\u3002");
        parts.push("     \u4F8B\uFF1Amain \u91CC\u5199 `if(Judge(a,op))`\uFF0C\u6A21\u677F\u53EA\u6709 InitStack/Push/Pop/IsEmpty\uFF0C\u90A3\u4E48\u7A7A\u4F4D\u91CC\u8981\u5199");
        parts.push("         `bool Judge(char a[], SqStack &S) { ... }`\uFF0C\u800C\u4E0D\u662F\u53EA\u5199 `int i=0; while(...)...`\u3002");
        parts.push("  \u5199\u9519\u8FD9\u4E00\u5C42\u7684\u540E\u679C\u5C31\u662F\u7F16\u8BD1\u9519\u8BEF\uFF08\u672A\u58F0\u660E\u7684\u6807\u8BC6\u7B26\uFF09\uFF0C\u6837\u4F8B\u518D\u5BF9\u4E5F\u6CA1\u7528\u3002");
        if (blanks > 0) {
          parts.push(`\uFF08\u4E5F\u53EF\u4EE5\u6539\u7528 \`// >>> c1\` \u2026 \`// <<< c1\` \u8FD9\u79CD\u7F16\u53F7\u6807\u8BB0\uFF0C\u5DE5\u5177\u4F1A\u6362\u6210\u9898\u9762\u7684 \`${proto.token}\`\uFF1B\u4F46**\u6807\u8BB0\u4E4B\u95F4\u53EA\u80FD\u653E\u7A7A\u4F4D\u4EE3\u7801**\uFF0C\u4E0D\u8981\u628A\u6A21\u677F\u539F\u6709\u5185\u5BB9\u3001\u51FD\u6570\u7B7E\u540D\u3001main \u4E00\u8D77\u6284\u8FDB\u6765\u3002\uFF09`);
        }
        const sampleBlock = renderSampleBlock(statement);
        if (sampleBlock) parts.push(sampleBlock);
        if (extra) {
          parts.push("");
          parts.push("===== \u989D\u5916\u8981\u6C42 =====");
          parts.push(extra);
        }
        parts.push("");
        parts.push("\u8BF7\u5F00\u59CB\u8F93\u51FA\uFF0C\u4E0D\u8981\u8F93\u51FA\u4EFB\u4F55\u89E3\u91CA\u6587\u5B57\u3002");
        return parts.join("\n");
      }
      function looksLikeStub(code) {
        const s = String(code || "").trim();
        if (!s) return "\u4EE3\u7801\u4E3A\u7A7A";
        if (s.length < 10) return `\u4EE3\u7801\u8FC7\u77ED\uFF08${s.length} \u5B57\u7B26\uFF09\uFF1A${s}`;
        const body = s.replace(/\s+/g, "");
        if (body.length < 30 && !/(for|while|if|return|scanf|cin|printf|cout|getchar|strlen|sort)/.test(body)) {
          return `\u7591\u4F3C\u7A7A\u58F3\uFF08${body.length} \u5B57\u7B26\u4E14\u65E0\u63A7\u5236\u6D41\uFF09\uFF1A${s.slice(0, 60)}`;
        }
        if (/^\s*puts?\(\s*["'].*["']\s*\)\s*;?\s*$/.test(s) && s.length < 40) {
          return `\u7591\u4F3C\u7A7A\u58F3\uFF1A${s.slice(0, 60)}`;
        }
        return "";
      }
      function buildUserPrompt({ statement, label, pid, cid, base, language = "C++", extra = "" }) {
        const parts = [];
        parts.push(`\u9898\u76EE\uFF1A${label || ""}\uFF08cid=${cid}, pid=${pid}\uFF09`);
        if (base) parts.push(`\u6765\u6E90\uFF1A${base}${SITE.endpoints.problem}?cid=${cid}&pid=${pid}`);
        parts.push(`\u76EE\u6807\u8BED\u8A00\uFF1A${language}`);
        parts.push("");
        parts.push("===== \u9898\u9762\u539F\u6587 =====");
        parts.push(statement || "(\u6CA1\u6709\u53D6\u5230\u9898\u9762\uFF0C\u8BF7\u6309\u9898\u53F7/\u5E38\u89C1\u9898\u578B\u7ED9\u51FA\u6700\u53EF\u80FD\u7684\u901A\u7528\u89E3\u6CD5)");
        const sampleBlock = renderSampleBlock(statement);
        if (sampleBlock) parts.push(sampleBlock);
        if (extra) {
          parts.push("");
          parts.push("===== \u989D\u5916\u8981\u6C42 =====");
          parts.push(extra);
        }
        parts.push("");
        parts.push("\u8BF7\u76F4\u63A5\u7ED9\u51FA\u5B8C\u6574\u6E90\u7801\u3002");
        return parts.join("\n");
      }
      var FILL_SYSTEM = [
        "\u4F60\u662F\u7ADE\u8D5B\u586B\u7A7A\u4EE3\u7801\u7684\u586B\u5145\u5668\u3002\u7528\u6237\u7ED9\u4F60\u4E00\u4E2A\u4EE3\u7801\u586B\u7A7A/\u7EC4\u5408\u63D0\u4EA4\u7684\u9898\u9762\uFF0C\u9898\u9762\u7684\u6A21\u677F\u91CC",
        "\u5DF2\u7ECF\u6709\u51FD\u6570\u7B7E\u540D\u3001#include \u548C main()\uFF0C\u4F60\u9700\u8981\u586B\u7684\u53EA\u662F\u7A7A\u4F4D\u91CC\u7684\u8BED\u53E5\u3002",
        "\u786C\u7EA6\u675F\uFF1A",
        "1. \u53EA\u8F93\u51FA\u7A7A\u4F4D\u91CC\u7684\u5185\u5BB9\uFF0C\u7EDD\u5BF9\u4E0D\u8981\u8F93\u51FA\u51FD\u6570\u7B7E\u540D\u3001main()\u3001#include\u3001\u6216\u6574\u6BB5\u7A0B\u5E8F\uFF1B",
        "2. \u6BCF\u4E2A\u7A7A\u4F4D\u7528\u6210\u5BF9\u6807\u8BB0\u5305\u88F9\uFF0C\u7F16\u53F7\u4ECE c1 \u5F00\u59CB\u4F9D\u6B21\u9012\u589E\uFF1A// >>> cN \u4E0E // <<< cN\uFF1B",
        "3. \u6BCF\u4E2A\u7A7A\u4F4D\u5FC5\u987B\u662F\u80FD\u76F4\u63A5\u7F16\u8BD1\u7684\u8BED\u53E5\uFF08\u901A\u5E38\u4EE5\u5206\u53F7\u7ED3\u5C3E\uFF09\uFF0C\u4E0D\u8981\u7559 TODO\u3001\u4E0D\u8981\u7559\u7701\u7565\u53F7\uFF1B",
        "4. \u4E0D\u8981\u8F93\u51FA\u4EFB\u4F55\u89E3\u91CA\u6587\u5B57\uFF0C\u53EA\u8F93\u51FA\u6807\u8BB0\u4E0E\u4EE3\u7801\u3002",
        // ★ 实测（历史案例）：模型没照题面"低于均价加、高于均价减"的规则，
        //   自创了 price*=1.2 / *=1.1 的系数 → 编译没问题但答案错。所以把"以题面为准 + 对样例"钉死。
        "5. \u4E25\u683C\u6309\u9898\u9762\u7684\u9898\u76EE\u63CF\u8FF0\u3001\u8F93\u5165/\u8F93\u51FA\u63CF\u8FF0\u6765\u5199\uFF0C\u6570\u503C\u89C4\u5219\u4EE5\u9898\u9762\u539F\u6587\u4E3A\u51C6\uFF0C\u4E0D\u8981\u81EA\u521B\u7CFB\u6570\u6216\u81C6\u9020\u89C4\u5219\uFF1B",
        '6. \u5199\u5B8C\u5148\u62FF\u9898\u9762"\u6837\u4F8B\u8F93\u5165"\u5728\u5FC3\u91CC\u63A8\u6F14\u4E00\u904D\u8F93\u51FA\uFF0C\u5FC5\u987B\u548C"\u6837\u4F8B\u8F93\u51FA"\u9010\u5B57\u8282\u4E00\u81F4\u518D\u4EA4\u3002',
        "7. \u53EA\u6309\u4E0A\u9762\u7684 // >>> cN / // <<< cN \u8F93\u51FA\uFF0C\u4E0D\u8981\u81EA\u5DF1\u5199 //pdsu \u4E4B\u7C7B\u7684\u7AD9\u70B9\u6807\u8BB0\uFF08\u5DE5\u5177\u4F1A\u81EA\u52A8\u66FF\u6362\u6210\u9898\u9762\u771F\u5B9E\u6807\u8BB0\uFF09\u3002",
        // ★ 历史案例：
        //   E 题填空里 Judge(a,b) 调 BF(a,b)，模型把 BF 写成"在 a 里找 b"，而调用处 a=病毒(短)、b=人(长)
        //   → 变成在人里找病毒变成了在病毒里找人，整题恒输出 NO；
        //   I 题题面明写"按 ASCII 码从小到大"，模型仍先字母后数字。
        //   两条都不是编译错误，只能靠"看调用处 + 对照样例"发现，所以单列成硬规则。
        "8. \u7A7A\u4F4D\u4E4B\u95F4\u5FC5\u987B\u81EA\u6D3D\uFF1A\u5148\u770B\u6A21\u677F\u91CC\u6BCF\u4E2A\u51FD\u6570**\u5728\u8C03\u7528\u5904**\u4F20\u7684\u662F\u4EC0\u4E48\uFF08\u8C01\u662F\u88AB\u641C\u7D22\u7684\u4E3B\u4E32\u3001\u8C01\u662F\u6A21\u5F0F\u4E32\u3001\u8C01\u4F1A\u88AB\u4FEE\u6539\uFF09\uFF0C",
        "   \u4F60\u586B\u7684\u5B9E\u73B0\u8981\u548C\u8C03\u7528\u5904\u5BF9\u5F97\u4E0A\uFF1B\u4E0D\u8981\u628A\u4E3B\u4E32/\u6A21\u5F0F\u4E32\u65B9\u5411\u5199\u53CD\uFF08\u5178\u578B\u75C7\u72B6\u662F\u6574\u9898\u6052\u8F93\u51FA No/NOT FOUND/0\uFF09\uFF1B",
        '9. \u8F93\u51FA\u683C\u5F0F\u4E0E\u987A\u5E8F\u4E25\u683C\u6309\u9898\u9762\u7684"\u8F93\u51FA"\u8BF4\u660E\uFF0C\u5E76\u76F4\u63A5\u548C\u6837\u4F8B\u8F93\u51FA\u9010\u5B57\u7B26\u6BD4\u5BF9\uFF1B\u4E0D\u8981\u51ED\u4E60\u60EF\u5B9A\u987A\u5E8F',
        '   \uFF08\u9898\u9762\u8BF4"\u6309 ASCII \u7801\u4ECE\u5C0F\u5230\u5927"\u65F6\uFF0C\u6570\u5B57 0-9 \u5728\u5B57\u6BCD A-Z \u4E4B\u524D\uFF0C\u4E0D\u662F\u5148\u5B57\u6BCD\u540E\u6570\u5B57\uFF09\u3002',
        // ★ 历史案例，三条新硬规则：
        "10. \u7A7A\u4F4D\u4E0D\u4E00\u5B9A\u53EA\u586B\u8BED\u53E5\u3002\u82E5\u6A21\u677F\u91CC main \u8C03\u7528\u4E86\u67D0\u4E2A\u51FD\u6570\uFF0C\u800C\u6574\u4EFD\u6A21\u677F\u90FD\u6CA1\u5B9A\u4E49\u5B83\uFF08\u5E38\u89C1\u4E8E\u53EA\u7ED9\u4E00\u5BF9\u7A7A\u4F4D\u7684\u9898\uFF09\uFF0C",
        "    \u8FD9\u4E2A\u7A7A\u4F4D\u8981\u586B\u7684\u5C31\u662F**\u6574\u4E2A\u51FD\u6570\u5B9A\u4E49**\uFF1A\u5E26\u8FD4\u56DE\u7C7B\u578B\u3001\u51FD\u6570\u540D\u3001\u53C2\u6570\u8868\u548C\u5927\u62EC\u53F7\uFF1B\u53CD\u4E4B\u82E5\u7A7A\u4F4D\u5728\u51FD\u6570\u4F53\u5185\uFF0C",
        "    \u5C31\u53EA\u5199\u8BED\u53E5\u3001\u7EDD\u4E0D\u80FD\u518D\u5199\u51FD\u6570\u5934\uFF08\u5426\u5219\u91CD\u590D\u5B9A\u4E49/\u51FD\u6570\u5957\u51FD\u6570\uFF0C\u5FC5\u7F16\u8BD1\u9519\u8BEF\uFF09\u3002main \u4E0E #include \u6C38\u8FDC\u4E0D\u8981\u5199\uFF1B",
        '11. \u9898\u9762"\u8F93\u5165\u63CF\u8FF0"\u91CC\u7684\u6BCF\u4E00\u6761\u7EA6\u675F\u90FD\u8981\u843D\u5B9E\uFF0C\u522B\u53EA\u770B\u6837\u4F8B\uFF1A\u5305\u62EC\u6B63\u8D1F\u6570\uFF08`-11` \u662F\u6570\u5B57\u4E0D\u662F\u8FD0\u7B97\u7B26\uFF09\u3001',
        "    \u591A\u4F4D\u6570\u3001\u524D\u5BFC\u96F6\u3001\u5927\u5C0F\u5199\u3001\u7A7A\u884C\u3001\u591A\u7EC4\u6570\u636E\u3001\u7ED3\u675F\u6807\u8BB0\uFF08\u5982 `0 0` \u8868\u793A\u7ED3\u675F\uFF09\uFF1B",
        '    \u2605 \u5C24\u5176\u6CE8\u610F"\u7B26\u53F7\u5224\u65AD"\u7684\u5148\u540E\u987A\u5E8F\uFF1A\u5148\u5224\u65AD"\u662F\u6570\u5B57"\uFF0C\u518D\u5224\u65AD"\u662F\u8FD0\u7B97\u7B26"\uFF0C\u4E0D\u80FD\u56E0\u4E3A\u9996\u5B57\u7B26\u662F - \u5C31\u76F4\u63A5\u5F53\u51CF\u53F7\uFF1B',
        '12. \u8981\u6C42"\u975E\u9012\u5F52/\u7528\u6808\u6A21\u62DF"\u65F6\uFF0C\u5148\u624B\u63A8\u4E00\u4E2A\u6700\u5C0F\u6837\u4F8B\uFF08\u4F8B\u5982 Ack(2,1)=5\u3001Ack(3,3)=61\uFF09\u786E\u8BA4\u80FD\u7EC8\u6B62\u518D\u4EA4\uFF1B',
        "    \u7981\u6B62\u7528\u8D1F\u6570\u5F53\u54E8\u5175\u6216\u4E0B\u6807\uFF08`stk[top][1] = -1` \u8FD9\u79CD\u4F1A\u5728 while \u91CC\u4E00\u8DEF\u4E0B\u63A8\u6210\u6B7B\u5FAA\u73AF \u2192 \u65F6\u95F4\u8D85\u9650\uFF09\u3002",
        "13. \u51E1\u662F\u8981\u52A8\u4E0B\u6807/\u6307\u9488\u7684\u9898\uFF08\u5FAA\u73AF\u961F\u5217\u3001\u6808\u3001\u94FE\u8868\u3001\u6570\u7EC4\u539F\u5730\u64CD\u4F5C\uFF09\uFF0C\u52A8\u7B14\u524D\u5148\u56DE\u7B54\u4E24\u4E2A\u95EE\u9898\uFF1A",
        '    \u2460\u8FD9\u4E2A\u6307\u9488\u6307\u5411"\u5143\u7D20\u672C\u8EAB"\u8FD8\u662F"\u5143\u7D20\u7684\u4E0B\u4E00\u683C\u7A7A\u4F4D"\uFF1F\u2461\u79FB\u52A8\u548C\u53D6\u503C\u8C01\u5728\u524D\uFF1F',
        "    \u8FD9\u4E24\u70B9\u5199\u53CD\u4EFB\u610F\u4E00\u4E2A\uFF0C\u7F16\u8BD1\u80FD\u8FC7\u3001\u6837\u4F8B\u5374\u4F1A\u6574\u4F53\u9519\u4F4D\uFF08\u5178\u578B\u75C7\u72B6\uFF1A\u8F93\u51FA\u5168\u662F 0/\u5783\u573E\u503C\uFF0C\u6216\u987A\u5E8F\u53CD\u4E86\uFF09\u3002",
        '    \u2605 \u5B9E\u5F55\uFF1A\u5FAA\u73AF\u961F\u5217"\u961F\u5934\u5165\u961F + \u961F\u5C3E\u51FA\u961F"\uFF0C\u5165\u961F\u540E rear \u4ECD\u505C\u5728 0\uFF08\u4ECE\u6CA1\u5199\u8FC7\u7684\u7A7A\u4F4D\uFF09\uFF0C',
        "    \u51FA\u961F\u82E5\u5148\u53D6 base[rear] \u518D\u51CF\u6307\u9488\uFF0C\u6BCF\u6B21\u90FD\u5728\u8BFB\u7A7A\u4F4D \u2192 \u5168\u9519\uFF1B\u5FC5\u987B\u5148\u79FB\u6307\u9488\u518D\u53D6\u503C\u3002",
        "    \u5199\u5B8C\u7528 3 \u4E2A\u5143\u7D20\u624B\u52A8\u8D70\u4E00\u904D\uFF0C\u628A\u6BCF\u4E00\u6B65\u7684\u6307\u9488\u503C\u548C\u53D6\u51FA\u7684\u5143\u7D20\u5199\u51FA\u6765\uFF0C\u4E0E\u6837\u4F8B\u6BD4\u5BF9\u3002",
        // ★ 2026-11-04 用户实测：题面第一行就写「组合提交代码，仅需要提交代码填空，
        //   不要把所有的都提交了，已经更新为 //pdsu-c1 类型，你应该提交 //pdsu-c1 ///pdsu-c1 形如此类」，
        //   模型还是交了整份程序 → 必错。这条必须是命令级的，不能被"顺手写个完整程序"盖过。
        "14. \u9898\u9762\u82E5\u51FA\u73B0\u300C\u7EC4\u5408\u63D0\u4EA4 / \u4EC5\u9700\u8981\u63D0\u4EA4\u4EE3\u7801\u586B\u7A7A / \u4E0D\u8981\u628A\u6240\u6709\u7684\u90FD\u63D0\u4EA4\u4E86 / \u5DF2\u7ECF\u66F4\u65B0\u4E3A XXX \u7C7B\u578B\u300D\uFF0C",
        "    \u8FD9\u662F\u786C\u6027\u89C4\u5B9A\uFF1A\u5148\u901A\u8BFB\u6A21\u677F\uFF0C\u628A\u6BCF\u4E00\u5904\u6807\u8BB0\uFF08\u5982 //pdsu-c1\uFF09\u627E\u51FA\u6765\uFF0C\u53EA\u5728\u8FD9\u4E9B\u6807\u8BB0\u4E4B\u95F4\u5199\u4EE3\u7801\uFF1B",
        "    \u6A21\u677F\u539F\u6709\u4EE3\u7801\u4E00\u4E2A\u5B57\u90FD\u4E0D\u8981\u6284\u56DE\u53BB\uFF0C\u66F4\u4E0D\u8981\u4EA4\u6574\u4EFD\u7A0B\u5E8F\uFF08#include / main / \u539F\u6709\u51FD\u6570\u5168\u90E8\u4E0D\u8981\uFF09\u3002",
        '15. \u4E00\u4E2A\u7A7A\u4F4D = \u4E00\u5BF9\u76F8\u540C\u6807\u8BB0\uFF08\u6807\u8BB0 \u2192 \u8BE5\u7A7A\u4F4D\u7684\u4EE3\u7801 \u2192 \u540C\u4E00\u4E2A\u6807\u8BB0\uFF09\u3002\u9898\u9762\u8BF4"\u5F62\u5982\u6B64\u7C7B"\u6216\u6240\u6709\u7A7A\u4F4D',
        "    \u5171\u7528\u540C\u4E00\u4E2A\u6807\u8BB0\u65F6\uFF0C\u5C31\u6309\u987A\u5E8F\u8FDE\u7EED\u8F93\u51FA\u591A\u5BF9\uFF0C\u4E0D\u8981\u81EA\u5DF1\u53D1\u660E c1/c2 \u7F16\u53F7\uFF0C\u6807\u8BB0\u4E4B\u95F4\u53EA\u653E\u4EE3\u7801\u3002"
      ].join("\n");
      var SUBMIT_MODES = ["full", "fill", "function"];
      function heuristicSubmitMode(statement, template = "") {
        const s = String(statement || "");
        const tpl = String(template || "");
        const protoTpl = tpl ? detectFillProtocol(tpl, { pairs: true }) : null;
        const protoStmt = detectFillProtocol(s, { pairs: false });
        const proto = protoTpl && protoTpl.blanks > 0 ? protoTpl : protoStmt;
        const strong = strongFillHint(s);
        if (proto.blanks > 0) {
          const fromTpl = !!(protoTpl && protoTpl.blanks > 0);
          return {
            mode: "fill",
            confident: true,
            protocol: proto,
            blanks: proto.blanks,
            via: fromTpl ? "template" : "statement-marker",
            reason: `${fromTpl ? "\u670D\u52A1\u7AEF\u6A21\u677F" : "\u9898\u9762"}\u91CC\u6709\u6807\u8BB0 ${proto.token}\uFF08${proto.blanks} \u4E2A\u7A7A\u4F4D\uFF09`
          };
        }
        if (strong || /组合提交|代码填空|补充代码|补全代码|完成下列/i.test(s)) {
          return {
            mode: "unresolved",
            confident: false,
            protocol: null,
            blanks: 0,
            via: "no-contract",
            reason: "\u9898\u9762\u8981\u6C42\u4EE3\u7801\u586B\u7A7A\uFF0C\u4F46\u670D\u52A1\u7AEF\u6A21\u677F/\u9898\u9762\u91CC\u6CA1\u6709\u53EF\u8BC6\u522B\u7684\u6807\u8BB0\uFF1B\u672A\u6784\u9020\u63D0\u4EA4\u683C\u5F0F\uFF0C\u8DF3\u8FC7\u672C\u9898"
          };
        }
        if (/只(?:需|需要)?提交[^。；\n]{0,15}(?:函数|类(?:定义)?|方法)|仅(?:需|需要)?提交[^。；\n]{0,15}(?:函数|类(?:定义)?|方法)|不(?:需|需要|必)包含[^。；\n]{0,10}main|不(?:需|需要)处理输入输出|代码(?:将|会被)插入|系统(?:会)?(?:自动)?提供[^。；\n]{0,12}main|无需[^。；\n]{0,8}main/i.test(s)) {
          return { mode: "function", confident: false, protocol: null, blanks: 0, reason: "\u9898\u9762\u63D0\u5230\u53EA\u9700\u63D0\u4EA4\u51FD\u6570/\u6A21\u677F\u7531\u7CFB\u7EDF\u63D0\u4F9B" };
        }
        return { mode: "full", confident: true, protocol: null, blanks: 0, via: "heuristic", reason: "\u65E0\u586B\u7A7A\u4FE1\u53F7\uFF0C\u6309\u5B8C\u6574\u7A0B\u5E8F\u63D0\u4EA4" };
      }
      function protocolFromToken(tok, blanks = 1) {
        const t = markerTokenOfLine(String(tok || "").trim());
        if (!t) return null;
        const inner = markerInner(t);
        const stem = markerStem(inner);
        const hasNum = !!stem && stem !== inner;
        const isBlock = t.startsWith("/*");
        const pattern = hasNum ? `${isBlock ? "/*" : "//"}${stem}%d${isBlock ? "*/" : ""}` : t;
        const n = Math.max(1, blanks | 0);
        const render = (i) => pattern.includes("%d") ? pattern.replace(/%d/g, String(i)) : pattern;
        const tokens = [];
        for (let i = 1; i <= n; i++) tokens.push(render(i));
        return { style: "marker", token: hasNum ? render(1) : t, pattern, blanks: n, tokens, render };
      }
      var FORMAT_CLASSIFY_SYSTEM = [
        "\u4F60\u662F OJ \u63D0\u4EA4\u683C\u5F0F\u5206\u6790\u5668\u3002\u7528\u6237\u7ED9\u4F60\u4E00\u9053\u9898\u7684\u9898\u9762\u539F\u6587\uFF0C\u4F60\u8981\u5224\u65AD\u8FD9\u9053\u9898\u8981\u6C42\u4EE5\u4EC0\u4E48\u5F62\u5F0F\u63D0\u4EA4\u4EE3\u7801\u3002",
        "\u53EA\u5141\u8BB8\u4E09\u79CD\u7B54\u6848\uFF1A",
        "- full\uFF1A\u63D0\u4EA4\u4E00\u4EFD\u5B8C\u6574\u53EF\u7F16\u8BD1\u7A0B\u5E8F\uFF08\u542B #include \u548C main()\uFF09\uFF0C\u4ECE\u6807\u51C6\u8F93\u5165\u8BFB\u3001\u5411\u6807\u51C6\u8F93\u51FA\u5199\uFF1B",
        "- fill\uFF1A\u4EE3\u7801\u586B\u7A7A/\u7EC4\u5408\u63D0\u4EA4\u3002\u9898\u9762\u7ED9\u51FA\u4E86\u5E26\u6807\u8BB0\uFF08\u5982 //pdsu-c1\uFF09\u7684\u4EE3\u7801\u6A21\u677F\uFF0C\u53EA\u9700\u63D0\u4EA4\u6807\u8BB0\u7A7A\u4F4D\u5185\u7684\u8BED\u53E5\uFF0C\u4E0D\u80FD\u5E26\u51FD\u6570\u7B7E\u540D/main/include\uFF1B",
        "- function\uFF1A\u53EA\u63D0\u4EA4\u6307\u5B9A\u51FD\u6570/\u7C7B\u7684\u5B9E\u73B0\uFF08\u5E26\u51FD\u6570\u7B7E\u540D\u4E0E\u51FD\u6570\u4F53\uFF09\uFF0C\u4E0D\u9700\u8981 main \u548C #include\uFF0C\u8BC4\u6D4B\u7CFB\u7EDF\u6A21\u677F\u4F1A\u8865\uFF1B",
        "\u5224\u65AD\u4F9D\u636E\u4EE5\u9898\u9762\u539F\u6587\u4E3A\u51C6\uFF1A\u9898\u9762\u7ED9\u4E86\u4EE3\u7801\u6A21\u677F\u4E14\u6709\u6807\u8BB0 \u2192 fill\uFF1B\u9898\u9762\u8BF4\u53EA\u9700\u63D0\u4EA4\u67D0\u51FD\u6570 \u2192 function\uFF1B",
        "\u9898\u9762\u63CF\u8FF0\u4E86\u8F93\u5165\u8F93\u51FA\u683C\u5F0F/\u6837\u4F8B\u8F93\u5165\u8F93\u51FA\u4E14\u6CA1\u7ED9\u6A21\u677F \u2192 full\u3002",
        '\u53EA\u8F93\u51FA\u4E00\u884C JSON\uFF08\u4E0D\u8981\u4EFB\u4F55\u89E3\u91CA\uFF09\uFF1A{"mode":"full \u6216 fill \u6216 function","blanks":\u6570\u5B57,"marker":"\u9898\u9762\u6807\u8BB0\u539F\u6587","reason":"\u4E00\u53E5\u8BDD"}',
        "mode=fill \u65F6 blanks \u586B\u7A7A\u4F4D\u4E2A\u6570\u3001marker \u586B\u9898\u9762\u91CC\u7A7A\u4F4D\u6807\u8BB0\u7684\u539F\u6587\uFF08\u5982 //pdsu-c1\uFF0C\u6CA1\u6709\u5C31\u586B\u7A7A\u4E32\uFF09\uFF1B",
        "\u5176\u4F59\u60C5\u51B5 blanks \u586B 0\u3001marker \u586B\u7A7A\u4E32\u3002"
      ].join("\n");
      function parseFormatClassify(text) {
        const m = String(text || "").match(/\{[\s\S]*?\}/);
        if (!m) return null;
        let j = null;
        try {
          j = JSON.parse(m[0]);
        } catch (e) {
          return null;
        }
        if (!j || !SUBMIT_MODES.includes(String(j.mode).toLowerCase())) return null;
        const blanks = parseInt(j.blanks, 10);
        return {
          mode: String(j.mode).toLowerCase(),
          blanks: Number.isFinite(blanks) && blanks > 0 ? blanks : String(j.mode).toLowerCase() === "fill" ? 1 : 0,
          marker: String(j.marker || "").trim(),
          reason: String(j.reason || "").slice(0, 120)
        };
      }
      async function analyzeSubmissionFormat(statement, { llmClient = null, template = "" } = {}) {
        const h = heuristicSubmitMode(statement, template);
        if (h.mode === "unresolved") return Object.assign({ via: "no-contract" }, h);
        if (h.confident) return Object.assign({ via: h.via || "template" }, h);
        if (!llmClient || !llmClient.baseUrl || !llmClient.model) {
          return Object.assign({ via: "heuristic(\u65E0\u6A21\u578B\u5BA2\u6237\u7AEF)" }, h);
        }
        try {
          const res = await llmClient.chat({
            system: FORMAT_CLASSIFY_SYSTEM,
            user: "===== \u9898\u9762\u539F\u6587 =====\n" + String(statement || "").slice(0, 12e3)
          });
          const c = parseFormatClassify(res.text || res.code || "");
          if (!c) return Object.assign({ via: "heuristic(\u6A21\u578B\u5206\u7C7B\u6CA1\u89E3\u6790\u51FA JSON)" }, h);
          if (c.mode === "fill") {
            const inTpl = template ? detectFillProtocol(template, { pairs: true }) : null;
            const inStmt = detectFillProtocol(statement);
            let proto = inTpl && inTpl.blanks > 0 ? inTpl : inStmt.blanks > 0 && inStmt.style === "marker" ? inStmt : null;
            if (!proto && c.marker && (String(template || "").includes(c.marker) || String(statement || "").includes(c.marker))) {
              proto = protocolFromToken(c.marker, c.blanks || 1);
            }
            if (!proto) {
              return {
                mode: "unresolved",
                confident: false,
                protocol: null,
                blanks: 0,
                via: "no-contract",
                reason: "\u6A21\u578B\u5224\u5B9A\u4E3A\u586B\u7A7A\uFF0C\u4F46\u6A21\u677F/\u9898\u9762\u91CC\u627E\u4E0D\u5230\u53EF\u8BC6\u522B\u7684\u6807\u8BB0\uFF1B\u672A\u6784\u9020\u63D0\u4EA4\u683C\u5F0F\uFF0C\u8DF3\u8FC7\u672C\u9898"
              };
            }
            return { mode: "fill", via: "llm", confident: true, blanks: proto.blanks, protocol: proto, reason: c.reason || "\u6A21\u578B\u5224\u5B9A\u4E3A\u4EE3\u7801\u586B\u7A7A" };
          }
          return {
            mode: c.mode,
            via: "llm",
            confident: true,
            blanks: 0,
            protocol: null,
            reason: c.reason || `\u6A21\u578B\u5224\u5B9A\u4E3A${c.mode === "function" ? "\u51FD\u6570\u63D0\u4EA4" : "\u5B8C\u6574\u7A0B\u5E8F"}`
          };
        } catch (e) {
          return Object.assign({ via: `heuristic(\u6A21\u578B\u5206\u7C7B\u5931\u8D25:${String(e && e.message || e).slice(0, 60)})` }, h);
        }
      }
      var FUNCTION_SYSTEM = [
        "\u4F60\u662F\u7ADE\u8D5B\u7A0B\u5E8F\u8BBE\u8BA1\u52A9\u624B\u3002\u8FD9\u9053\u9898\u7684\u8BC4\u6D4B\u6A21\u677F\u7531\u7CFB\u7EDF\u63D0\u4F9B\uFF08\u5DF2\u542B #include\u3001using namespace \u548C main()\uFF09\uFF0C",
        "\u4F60\u53EA\u9700\u8981\u63D0\u4EA4\u9898\u76EE\u8981\u6C42\u7684\u51FD\u6570/\u7C7B\u5B9E\u73B0\u672C\u8EAB\u3002",
        "\u786C\u7EA6\u675F\uFF1A",
        "1. \u53EA\u8F93\u51FA\u4E00\u4E2A ```cpp \u4EE3\u7801\u5757\uFF0C\u5757\u5185\u662F\u51FD\u6570/\u7C7B\u7684\u5B8C\u6574\u5B9A\u4E49\uFF08\u5E26\u51FD\u6570\u7B7E\u540D\u3001\u5E26\u82B1\u62EC\u53F7\u51FD\u6570\u4F53\uFF09\uFF1B",
        "2. \u7EDD\u5BF9\u4E0D\u8981\u5199 main()\u3001#include\u3001using namespace std\uFF08\u6A21\u677F\u91CC\u5DF2\u7ECF\u6709\u4E86\uFF09\uFF1B",
        "3. \u51FD\u6570\u540D\u3001\u53C2\u6570\u7C7B\u578B\u3001\u8FD4\u56DE\u7C7B\u578B\u5FC5\u987B\u4E0E\u9898\u9762\u7ED9\u51FA\u7684\u58F0\u660E\u9010\u5B57\u4E00\u81F4\uFF1B",
        "4. \u4E25\u683C\u6309\u9898\u9762\u7684\u9898\u76EE\u63CF\u8FF0\u6765\u5199\uFF0C\u5199\u5B8C\u62FF\u6837\u4F8B\u5728\u5FC3\u91CC\u63A8\u6F14\u4E00\u904D\uFF1B",
        "5. \u9898\u9762\u91CC\u82E5\u8FD8\u6709\u522B\u7684\u51FD\u6570\u8C03\u7528\u4F60\u7684\u5B9E\u73B0\uFF0C\u5148\u770B\u6E05\u8C03\u7528\u5904\u5404\u4E2A\u5B9E\u53C2\u662F\u4EC0\u4E48\u518D\u52A8\u624B\uFF0C\u522B\u628A\u4E3B\u4E32/\u6A21\u5F0F\u4E32\u641E\u53CD\uFF1B",
        "6. \u8F93\u51FA\u987A\u5E8F/\u5927\u5C0F\u5199/\u5206\u9694\u7B26\u4E25\u683C\u7167\u9898\u9762\u7684\u8F93\u51FA\u8BF4\u660E\u4E0E\u6837\u4F8B\u8F93\u51FA\uFF0C\u522B\u51ED\u4E60\u60EF\uFF1B",
        "7. \u4E0D\u8981\u8F93\u51FA\u4EFB\u4F55\u89E3\u91CA\u6587\u5B57\u3002"
      ].join("\n");
      function buildFunctionUserPrompt({ statement, label, pid, cid, base, language = "C++", extra = "" }) {
        const parts = [];
        parts.push(`\u9898\u76EE\uFF1A${label || ""}\uFF08cid=${cid}, pid=${pid}\uFF09`);
        if (base) parts.push(`\u6765\u6E90\uFF1A${base}${SITE.endpoints.problem}?cid=${cid}&pid=${pid}`);
        parts.push(`\u76EE\u6807\u8BED\u8A00\uFF1A${language}`);
        parts.push("\u9898\u578B\uFF1A**\u51FD\u6570\u63D0\u4EA4**\u3002\u8BC4\u6D4B\u7CFB\u7EDF\u6A21\u677F\u4F1A\u8865 #include \u4E0E main()\uFF0C\u4F60\u53EA\u63D0\u4EA4\u9700\u8981\u7684\u51FD\u6570/\u7C7B\u5B9A\u4E49\u3002");
        parts.push("");
        parts.push("===== \u9898\u9762\u539F\u6587 =====");
        parts.push(statement || "(\u6CA1\u6709\u53D6\u5230\u9898\u9762)");
        const sampleBlock = renderSampleBlock(statement);
        if (sampleBlock) parts.push(sampleBlock);
        if (extra) {
          parts.push("");
          parts.push("===== \u989D\u5916\u8981\u6C42 =====");
          parts.push(extra);
        }
        parts.push("");
        parts.push("\u8BF7\u76F4\u63A5\u7ED9\u51FA\u51FD\u6570/\u7C7B\u5B9A\u4E49\uFF08\u4E00\u4E2A ```cpp \u4EE3\u7801\u5757\uFF0C\u4E0D\u8981 main\u3001\u4E0D\u8981 #include\uFF09\u3002");
        return parts.join("\n");
      }
      module.exports = {
        LlmClient,
        extractCode,
        guessLanguage,
        buildUserPrompt,
        DEFAULT_SYSTEM,
        FILL_SYSTEM,
        FUNCTION_SYSTEM,
        detectFillTask,
        parseFillAnswer,
        buildFillSubmission,
        buildFillUserPrompt,
        looksLikeStub,
        stripFunctionShells,
        countStatementBlanks,
        looksLikeTemplatePart,
        detectFillProtocol,
        markerTokenOfLine,
        markerStem,
        markerInner,
        protocolFromToken,
        strongFillHint,
        extractSubmitHint,
        STRONG_FILL_RE,
        markerPairs,
        squash,
        heuristicSubmitMode,
        analyzeSubmissionFormat,
        parseFormatClassify,
        buildFunctionUserPrompt,
        FORMAT_CLASSIFY_SYSTEM,
        SUBMIT_MODES,
        extractSamples,
        renderSampleBlock,
        composeFullProgram,
        normalizeSampleOutput,
        extractRunOutput,
        SAMPLE_CHECK_SYSTEM,
        buildSampleCheckPrompt,
        funcNameOf,
        collectFuncNames,
        collectTypeNames,
        undefinedCalls,
        missingFuncDefs,
        stripMarkerLines
      };
    }
  });

  // lib/retry.js
  var require_retry = __commonJS({
    "lib/retry.js"(exports, module) {
      "use strict";
      init_buffer_global();
      init_process_global();
      function retryFeedback(prev, detail, prevCode) {
        if (!prev) return "";
        const v = String(prev.verdict || "\u672A\u901A\u8FC7");
        const head = `\u4E0A\u4E00\u6B21\u63D0\u4EA4\u5224\u51B3\u4E3A\u300C${v}\u300D\u3002\u8BF7\u91CD\u65B0\u5BA1\u9898\u540E\u4FEE\u6B63\u3002`;
        const measured = [];
        if (prev.time != null && prev.time !== "" && prev.time !== 0) measured.push(`\u8FD0\u884C\u8017\u65F6 ${prev.time}ms`);
        if (prev.memory != null && prev.memory !== "" && prev.memory !== 0) measured.push(`\u5360\u7528\u5185\u5B58 ${prev.memory}KB`);
        let dataLine = "";
        if (measured.length) {
          dataLine = `
\u3010\u672C\u6B21\u5B9E\u6D4B\u3011${measured.join("\uFF0C")}\u3002`;
          if (/时间超限/.test(v)) {
            dataLine += "\u7A0B\u5E8F\u786E\u5B9E\u5728\u8DD1\uFF08\u4E0D\u662F\u6B7B\u5728\u90A3\u4E0D\u52A8\uFF09\uFF0C\u662F**\u590D\u6742\u5EA6**\u8D85\u51FA\u65F6\u9650\uFF1A\u8981\u6362\u66F4\u4F18\u7B97\u6CD5\u6216\u526A\u679D/\u8BB0\u5FC6\u5316\uFF0C\u5FAE\u8C03\u5E38\u6570\u6CA1\u7528\u3002\n";
          } else if (/运行错误/.test(v)) {
            dataLine += "\u662F\u4E2D\u9014\u5D29\u6E83\uFF0C\u4E0D\u662F\u8F93\u51FA\u9519\uFF1A\u4F18\u5148\u67E5\u6570\u7EC4\u8D8A\u754C\u3001\u7A7A\u6307\u9488\u3001\u9664\u96F6\u3002\n";
          } else if (/答案错误|格式错误/.test(v)) {
            dataLine += "\u7A0B\u5E8F\u5B8C\u6574\u8DD1\u5B8C\u6CA1\u6709\u5D29\u6E83\uFF0C\u9519\u7684\u662F**\u8F93\u51FA\u5185\u5BB9/\u903B\u8F91**\u672C\u8EAB\uFF0C\u4E0E\u5D29\u6E83\u65E0\u5173\u3002\n";
          }
        }
        const raw = String(detail || "").trim();
        const proof = raw ? `
\u3010OJ \u5224\u5B9A\u539F\u6587\uFF08\u5E26\u884C\u53F7\uFF0C\u9010\u6761\u5BF9\u5E94\u5230\u4F60\u5199\u7684\u4EE3\u7801\u4E0A\uFF0C\u522B\u6574\u6BB5\u91CD\u5199\u65E0\u5173\u90E8\u5206\uFF09\u3011
\`\`\`
${raw}
\`\`\`
` : "";
        const codePart = String(prevCode || "").trim() ? `
\u3010\u4F60\u4E0A\u4E00\u7248\u63D0\u4EA4\u7684\u4EE3\u7801 \u2014\u2014 \u5224\u51B3\u300C${v}\u300D\u3011
\`\`\`
${String(prevCode).trim()}
\`\`\`
\u8981\u6C42\uFF1A\u5148\u9010\u884C\u8BFB\u61C2\u4E0A\u9762\u8FD9\u4EFD\u4EE3\u7801\uFF0C\u660E\u786E\u6307\u51FA\u662F\u54EA\u4E00\u884C/\u54EA\u51E0\u884C\u5BFC\u81F4\u4E86\u8FD9\u6B21\u5224\u51B3\uFF0C\u7136\u540E\u53EA\u4FEE\u6B63\u9519\u8BEF\u4E4B\u5904\u3002
\u5982\u679C\u4F60\u53D1\u73B0\u81EA\u5DF1\u53C8\u8981\u5199\u51FA\u548C\u4E0A\u4E00\u7248\u51E0\u4E4E\u4E00\u6837\u7684\u4EE3\u7801\uFF0C\u8BF4\u660E\u4F60\u6B63\u5728\u91CD\u590D\u540C\u4E00\u4E2A\u9519\u8BEF\uFF0C\u505C\u4E0B\u6765\u56DE\u5230\u9898\u9762\uFF08\u5C24\u5176\u770B\u6A21\u677F\u91CC\u6BCF\u4E2A\u51FD\u6570\u5728\u8C03\u7528\u5904\u6536\u5230\u7684\u5B9E\u53C2\u662F\u4EC0\u4E48\u89D2\u8272\uFF09\uFF0C\u6362\u6B63\u786E\u7684\u5199\u6CD5\u3002
\u7EDD\u5BF9\u4E0D\u8981\u539F\u6837\u91CD\u53D1 \u2014\u2014 \u540C\u6837\u7684\u4EE3\u7801\u518D\u4EA4\u4E00\u904D\u53EA\u4F1A\u5F97\u5230\u540C\u6837\u7684\u5224\u51B3\u3002
` : "";
        if (/编译错误/.test(v)) {
          return head + dataLine + proof + codePart + '\n\u8FD9\u6B21\u662F\u7F16\u8BD1\u9519\u8BEF\uFF0C\u6309\u987A\u5E8F\u6392\u67E5\uFF1A\n\u2460 \u6A21\u677F\u91CC\uFF08\u5C24\u5176 main \u91CC\uFF09\u8C03\u7528\u4E86\u3001\u4F46\u6574\u4EFD\u6A21\u677F\u90FD\u6CA1\u5B9A\u4E49\u7684\u51FD\u6570 \u2014\u2014 \u8FD9\u79CD\u7A7A\u4F4D\u8981\u5199**\u5B8C\u6574\u7684\u51FD\u6570\u5B9A\u4E49**\uFF08\u8FD4\u56DE\u7C7B\u578B + \u51FD\u6570\u540D + \u53C2\u6570\u8868 + \u5927\u62EC\u53F7\uFF09\uFF0C\u53EA\u5199\u51FD\u6570\u4F53\u8BED\u53E5\u4F1A\u62A5"\u672A\u58F0\u660E\u7684\u6807\u8BC6\u7B26"\uFF1B\n\u2461 \u53CD\u8FC7\u6765\uFF0C\u6A21\u677F\u91CC\u5DF2\u7ECF\u6709\u7B7E\u540D\u7684\u7A7A\u4F4D\u53EA\u5199\u8BED\u53E5\uFF0C\u7EDD\u4E0D\u80FD\u518D\u5199\u51FD\u6570\u5934\uFF08\u4F1A\u51FD\u6570\u5957\u51FD\u6570/\u91CD\u590D\u5B9A\u4E49\uFF09\uFF1B\n\u2462 \u53D8\u91CF\u4E0E\u51FD\u6570\u662F\u5426\u90FD\u5728\u4F7F\u7528\u524D\u58F0\u660E\u8FC7\u3001\u5206\u53F7\u4E0E\u82B1\u62EC\u53F7\u662F\u5426\u914D\u5BF9\u3001\u6709\u6CA1\u6709\u7528\u5230\u6A21\u677F\u91CC\u6839\u672C\u4E0D\u5B58\u5728\u7684\u540D\u5B57\u3002';
        }
        if (/时间超限/.test(v)) {
          return head + dataLine + proof + codePart + "\n\u8FD9\u6B21\u662F\u65F6\u95F4\u8D85\u9650\uFF0C\u6309\u987A\u5E8F\u6392\u67E5\uFF1A\n\u2460 \u5FAA\u73AF\u662F\u5426\u771F\u4F1A\u7ED3\u675F \u2014\u2014 \u7528\u8D1F\u6570\u5F53\u4E0B\u6807/\u54E8\u5175\u6700\u5BB9\u6613\u4E00\u8DEF\u4E0B\u63A8\u6210\u6B7B\u5FAA\u73AF\uFF1B\n\u2461 \u9012\u5F52\u662F\u5426\u6536\u655B\u3001\u6709\u6CA1\u6709\u91CD\u590D\u8BA1\u7B97\uFF08\u5FC5\u8981\u65F6\u8BB0\u5FC6\u5316\uFF09\uFF1B\n\u2462 \u590D\u6742\u5EA6\u662F\u5426\u8D85\u8FC7\u9898\u9762\u6570\u636E\u8303\u56F4\uFF08\u8BE5 O(n) \u7684\u5199\u6210\u4E86 O(n^2)\uFF09\u3002";
        }
        if (/运行错误/.test(v)) {
          return head + dataLine + proof + codePart + "\n\u8FD9\u6B21\u662F\u8FD0\u884C\u9519\u8BEF\uFF0C\u91CD\u70B9\u67E5\uFF1A\u6570\u7EC4\u8D8A\u754C\u3001\u7A7A\u6808/\u7A7A\u6307\u9488\u3001\u9664\u96F6\u3001\u8BFB\u5230\u672A\u521D\u59CB\u5316\u7684\u53D8\u91CF\u3002";
        }
        if (/答案错误|格式错误|输出超限/.test(v)) {
          return head + dataLine + proof + codePart + '\n\u8FD9\u6B21\u662F\u7B54\u6848/\u683C\u5F0F\u4E0D\u5BF9\uFF0C\u91CD\u70B9\u6838\u5BF9\u56DB\u4EF6\u4E8B\uFF1A\n\u2460 \u6837\u4F8B\uFF1A\u628A\u4F60\u7684\u4EE3\u7801\u6309\u9898\u9762"\u6837\u4F8B\u8F93\u5165"\u8DD1\u4E00\u904D\uFF0C\u8F93\u51FA\u8981\u548C"\u6837\u4F8B\u8F93\u51FA"\u9010\u5B57\u7B26\u4E00\u81F4\uFF08\u987A\u5E8F/\u5927\u5C0F\u5199/\u5206\u9694\u7B26/\u6362\u884C\uFF09\uFF1B\n\u2461 \u4E0B\u6807/\u6307\u9488\u7684\u79FB\u52A8\u65B9\u5411\u4E0E\u987A\u5E8F\uFF1A\u5148\u53D6\u503C\u8FD8\u662F\u5148\u79FB\u6307\u9488\u3001\u6307\u9488\u671D\u5927\u4E0B\u6807\u8FD8\u662F\u5C0F\u4E0B\u6807\u8D70\uFF0C\u5199\u53CD\u4E00\u4E2A\u5C31\u4F1A\u6574\u4F53\u9519\u4F4D\u6216\u8BFB\u5230\u4ECE\u6CA1\u5199\u8FC7\u7684\u7A7A\u4F4D\uFF08\u5FAA\u73AF\u961F\u5217\u3001\u6808\u3001\u94FE\u8868\u8FD9\u7C7B\u9898\u9AD8\u53D1\uFF09\uFF1B\n\u2462 \u8C03\u7528\u5173\u7CFB\uFF1A\u82E5\u6A21\u677F\u91CC\u6709\u591A\u4E2A\u51FD\u6570\uFF0C\u770B\u5B83\u4EEC\u5728\u8C03\u7528\u5904\u5404\u4F20\u4E86\u4EC0\u4E48\uFF08\u8C01\u88AB\u641C\u7D22\u3001\u8C01\u88AB\u4FEE\u6539\uFF09\uFF0C\u522B\u628A\u4E3B\u4E32/\u6A21\u5F0F\u4E32\u5199\u53CD\uFF1B\n\u2463 \u522B\u53EA\u770B\u6837\u4F8B\uFF1A\u9898\u9762\u8F93\u5165\u63CF\u8FF0\u91CC\u7684\u6BCF\u6761\u7EA6\u675F\uFF08\u6B63\u8D1F\u6570\u3001\u591A\u4F4D\u6570\u3001\u591A\u7EC4\u6570\u636E\u3001\u7ED3\u675F\u6807\u8BB0\uFF09\u90FD\u8981\u7167\u987E\u5230\u3002';
        }
        return head + dataLine + proof + codePart;
      }
      function sameCode(a, b) {
        return String(a || "").replace(/\s+/g, "") === String(b || "").replace(/\s+/g, "");
      }
      module.exports = { retryFeedback, sameCode };
    }
  });

  // extension/shim/fs-stub.js
  var require_fs_stub = __commonJS({
    "extension/shim/fs-stub.js"(exports, module) {
      "use strict";
      init_buffer_global();
      init_process_global();
      module.exports = {
        mkdirSync() {
        },
        readFileSync() {
          throw new Error("no fs in browser");
        },
        writeFileSync() {
        },
        renameSync() {
        },
        rmSync() {
        },
        existsSync() {
          return false;
        }
      };
    }
  });

  // extension/shim/os-stub.js
  var require_os_stub = __commonJS({
    "extension/shim/os-stub.js"(exports, module) {
      "use strict";
      init_buffer_global();
      init_process_global();
      module.exports = { homedir() {
        return "/";
      }, tmpdir() {
        return "/tmp";
      }, EOL: "\n" };
    }
  });

  // lib/srcnorm.js
  var require_srcnorm = __commonJS({
    "lib/srcnorm.js"(exports, module) {
      "use strict";
      init_buffer_global();
      init_process_global();
      var KEYWORDS = /* @__PURE__ */ new Set([
        "alignas",
        "alignof",
        "and",
        "auto",
        "bool",
        "break",
        "case",
        "catch",
        "char",
        "class",
        "const",
        "constexpr",
        "continue",
        "default",
        "delete",
        "do",
        "double",
        "else",
        "enum",
        "explicit",
        "extern",
        "false",
        "float",
        "for",
        "friend",
        "goto",
        "if",
        "inline",
        "int",
        "long",
        "mutable",
        "namespace",
        "new",
        "noexcept",
        "not",
        "nullptr",
        "operator",
        "or",
        "private",
        "protected",
        "public",
        "register",
        "return",
        "short",
        "signed",
        "sizeof",
        "static",
        "static_cast",
        "struct",
        "switch",
        "template",
        "this",
        "throw",
        "true",
        "try",
        "typedef",
        "typename",
        "union",
        "unsigned",
        "using",
        "virtual",
        "void",
        "volatile",
        "while",
        "size_t",
        "string",
        "int64_t",
        "uint64_t",
        "int32_t",
        "uint32_t"
      ]);
      var TYPE_WORDS = /* @__PURE__ */ new Set([
        "int",
        "char",
        "short",
        "long",
        "float",
        "double",
        "bool",
        "unsigned",
        "signed",
        "auto",
        "size_t",
        "int64_t",
        "uint64_t",
        "int32_t",
        "uint32_t",
        "void"
      ]);
      function stripComments(src) {
        const s = String(src || "");
        let out = "";
        for (let i = 0; i < s.length; i++) {
          const c = s[i], n = s[i + 1];
          if (c === '"' || c === "'") {
            const quote = c;
            out += c;
            i++;
            while (i < s.length) {
              out += s[i];
              if (s[i] === "\\") {
                out += s[i + 1] || "";
                i += 2;
                continue;
              }
              if (s[i] === quote) break;
              i++;
            }
            continue;
          }
          if (c === "/" && n === "/") {
            while (i < s.length && s[i] !== "\n") i++;
            continue;
          }
          if (c === "/" && n === "*") {
            i += 2;
            while (i < s.length && !(s[i] === "*" && s[i + 1] === "/")) i++;
            i++;
            continue;
          }
          out += c;
        }
        return out;
      }
      function tokenize(src) {
        const toks = [];
        for (let i = 0; i < src.length; ) {
          const c = src[i];
          if (/\s/.test(c)) {
            i++;
            continue;
          }
          if (c === '"' || c === "'") {
            const q = c;
            let j = i + 1;
            while (j < src.length) {
              if (src[j] === "\\") {
                j += 2;
                continue;
              }
              if (src[j] === q) {
                j++;
                break;
              }
              j++;
            }
            toks.push({ k: "lit", v: src.slice(i, j) });
            i = j;
            continue;
          }
          const id = /^[A-Za-z_]\w*/.exec(src.slice(i));
          if (id) {
            toks.push({ k: "id", v: id[0] });
            i += id[0].length;
            continue;
          }
          const num = /^\d[\w.]*/.exec(src.slice(i));
          if (num) {
            toks.push({ k: "num", v: num[0] });
            i += num[0].length;
            continue;
          }
          if (c === "-" && src[i + 1] === ">") {
            toks.push({ k: "p", v: "->" });
            i += 2;
            continue;
          }
          if (c === ":" && src[i + 1] === ":") {
            toks.push({ k: "p", v: "::" });
            i += 2;
            continue;
          }
          toks.push({ k: "p", v: c });
          i++;
        }
        return toks;
      }
      function collectLocals(toks) {
        const locals = /* @__PURE__ */ new Set();
        for (let i = 0; i < toks.length; i++) {
          if (toks[i].k !== "id" || !TYPE_WORDS.has(toks[i].v)) continue;
          let j = i + 1;
          while (j < toks.length) {
            const t = toks[j];
            if (t.k === "p" && (t.v === "*" || t.v === "&")) {
              j++;
              continue;
            }
            if (t.k === "id") {
              locals.add(t.v);
              j++;
              while (j < toks.length) {
                const u = toks[j];
                if (u.k === "p" && (u.v === ";" || u.v === ")" || u.v === "=" || u.v === "{" || u.v === "[")) break;
                if (u.k === "p" && u.v === ",") {
                  j++;
                  break;
                }
                j++;
              }
              if (j < toks.length && toks[j].k === "p" && toks[j].v === ",") {
                j++;
                continue;
              }
              break;
            }
            break;
          }
        }
        return locals;
      }
      function normalizeSource(src) {
        const text = stripComments(src);
        const lines = text.split(/\r?\n/);
        const kept = lines.map((ln) => /^\s*#/.test(ln) ? ln.trim() : null);
        const nonPre = lines.map((ln, i) => kept[i] == null ? ln : "").join("\n");
        const toks = tokenize(nonPre);
        const locals = collectLocals(toks);
        const map = /* @__PURE__ */ new Map();
        let seq = 0;
        const out = toks.map((t, idx) => {
          if (t.k !== "id") return t.v;
          const prev = toks[idx - 1];
          const next = toks[idx + 1];
          const isMember = prev && prev.k === "p" && (prev.v === "." || prev.v === "->" || prev.v === "::");
          const isCall = next && next.k === "p" && next.v === "(";
          if (KEYWORDS.has(t.v) || isMember || isCall || !locals.has(t.v)) return t.v;
          if (!map.has(t.v)) map.set(t.v, `L${++seq}`);
          return map.get(t.v);
        }).join(" ");
        const pre = kept.filter((x) => x != null).join("\n");
        return pre ? `${pre}
${out}` : out;
      }
      function hashNorm(src) {
        const s = normalizeSource(src).replace(/\s+/g, "");
        let h = 2166136261;
        for (let i = 0; i < s.length; i++) {
          h ^= s.charCodeAt(i);
          h = h * 16777619 >>> 0;
        }
        return h.toString(16).padStart(8, "0");
      }
      module.exports = { stripComments, normalizeSource, hashNorm };
    }
  });

  // lib/memory.js
  var require_memory = __commonJS({
    "lib/memory.js"(exports, module) {
      "use strict";
      init_buffer_global();
      init_process_global();
      var fs = null;
      var os = null;
      try {
        fs = require_fs_stub();
      } catch (e) {
      }
      try {
        os = require_os_stub();
      } catch (e) {
      }
      var path = (() => {
        try {
          return __require("path");
        } catch (e) {
          return null;
        }
      })();
      var { hashNorm } = require_srcnorm();
      var fsUsable = (() => {
        if (!fs || typeof fs.readFileSync !== "function") return false;
        try {
          fs.readFileSync("__oj_fs_probe__.tmp");
          return true;
        } catch (e) {
          return !!(e && e.code);
        }
      })();
      var MAX_ATTEMPTS = 20;
      function hashSource(src) {
        const s = String(src || "").replace(/\s+/g, "");
        let h = 2166136261;
        for (let i = 0; i < s.length; i++) {
          h ^= s.charCodeAt(i);
          h = h * 16777619 >>> 0;
        }
        return h.toString(16).padStart(8, "0");
      }
      function keyFor(base, cid) {
        const host = String(base || "").replace(/^https?:\/\//, "").replace(/[^a-z0-9.]/gi, "_") || "oj";
        return `${host}_cid${cid == null ? "" : cid}`;
      }
      function fileFor(base, cid) {
        const key = keyFor(base, cid);
        if (!path) return key;
        return path.join(verdictDir(), `${key}.json`);
      }
      function verdictDir() {
        if (!fsUsable) return "";
        if (process.env.OJ_VERDICT_DIR) return process.env.OJ_VERDICT_DIR;
        const join = path ? path.join : (...a) => a.join("/");
        const local = join(__dirname, "..", "verdicts");
        try {
          fs.mkdirSync(local, { recursive: true });
          return local;
        } catch (e) {
        }
        const home = join(os && os.homedir ? os.homedir() : "/tmp", ".oj-batch", "verdicts");
        try {
          fs.mkdirSync(home, { recursive: true });
        } catch (e) {
        }
        return home;
      }
      function backendGet(key) {
        if (fsUsable) {
          try {
            return fs.readFileSync(fileForKey(key), "utf8");
          } catch (e) {
            return null;
          }
        }
        try {
          if (typeof localStorage !== "undefined") return localStorage.getItem("ojv:" + key) || null;
        } catch (e) {
        }
        return null;
      }
      function fileForKey(key) {
        if (!path) return key;
        return path.join(verdictDir(), `${key}.json`);
      }
      function backendSet(key, json) {
        if (fsUsable) {
          const file = fileForKey(key);
          try {
            const join = path ? path.join : (...a) => a.join("/");
            fs.mkdirSync(path ? path.dirname(file) : ".", { recursive: true });
            const tmp = `${file}.tmp`;
            fs.writeFileSync(tmp, json, "utf8");
            fs.renameSync(tmp, file);
            return true;
          } catch (e) {
            return false;
          }
        }
        try {
          if (typeof localStorage !== "undefined") {
            localStorage.setItem("ojv:" + key, json);
            return true;
          }
        } catch (e) {
        }
        return false;
      }
      function loadVerdicts(base, cid) {
        try {
          const raw = backendGet(keyFor(base, cid));
          if (raw) {
            const data = JSON.parse(raw);
            if (data && typeof data.pids === "object") return data;
          }
        } catch (e) {
        }
        return { pids: {} };
      }
      function numOrNull(v) {
        if (v == null || v === "") return null;
        const n = parseInt(v, 10);
        return Number.isFinite(n) ? n : null;
      }
      function recordVerdict(base, cid, entry) {
        if (!entry || entry.pid == null || String(entry.pid) === "") return null;
        const data = loadVerdicts(base, cid);
        const pid = String(entry.pid);
        if (!data.pids[pid]) data.pids[pid] = { attempts: [] };
        const rec = data.pids[pid];
        rec.attempts.push({
          at: (/* @__PURE__ */ new Date()).toISOString(),
          label: entry.label || "",
          verdict: String(entry.verdict || ""),
          hash: hashSource(entry.source),
          nhash: hashNorm(entry.source),
          // 二级指纹：去注释 + 局部变量归一，用于识别"换汤不换药"
          time: numOrNull(entry.time),
          memory: numOrNull(entry.memory),
          submitId: entry.submitId == null ? null : entry.submitId,
          ce: String(entry.ceDetail || "").slice(0, 600)
        });
        if (rec.attempts.length > MAX_ATTEMPTS) rec.attempts = rec.attempts.slice(-MAX_ATTEMPTS);
        rec.lastVerdict = rec.attempts[rec.attempts.length - 1].verdict;
        rec.lastHash = rec.attempts[rec.attempts.length - 1].hash;
        if (!entry.ac && entry.source) rec.lastSource = String(entry.source).slice(0, 6e4);
        if (entry.ac) rec.lastSource = "";
        try {
          backendSet(keyFor(base, cid), JSON.stringify(data, null, 1));
        } catch (e) {
        }
        return rec;
      }
      function seenHashes(rec) {
        return new Set((rec && rec.attempts || []).map((a) => a.hash).filter(Boolean));
      }
      function seenNormHashes(rec) {
        return new Set((rec && rec.attempts || []).map((a) => a.nhash).filter(Boolean));
      }
      function historyHint(rec, limit = 6) {
        if (!rec || !rec.attempts || !rec.attempts.length) return "";
        const list = rec.attempts.slice(-limit);
        const lines = list.map((a, i) => {
          const n = rec.attempts.length - list.length + i + 1;
          const extra = [];
          if (a.time != null && a.time !== "") extra.push(`\u8017\u65F6 ${a.time}ms`);
          if (a.memory != null && a.memory !== "") extra.push(`\u5185\u5B58 ${a.memory}KB`);
          if (a.ce) extra.push(`\u62A5\u9519\u9996\u884C: ${String(a.ce).split(/\r?\n/)[0].slice(0, 120)}`);
          return `  \u7B2C${n}\u6B21\uFF1A${a.verdict}${extra.length ? "\uFF08" + extra.join("\uFF0C") + "\uFF09" : ""}`;
        });
        const out = ["===== \u8FD9\u9053\u9898\u7684\u5386\u53F2\u63D0\u4EA4\u8BB0\u5F55\uFF08\u6B64\u524D\u8FD0\u884C\u5DF2\u4EA4\u8FC7\uFF0C\u522B\u91CD\u8D70\u8001\u8DEF\uFF09====="];
        out.push(...lines);
        if (/^正确/.test(String(rec.lastVerdict || ""))) {
          out.push("\u4E0A\u4E00\u8F6E\u5DF2\u7ECF AC\uFF0C\u6B63\u5E38\u53D1\u6325\u5373\u53EF\u3002");
        } else if (rec.lastSource) {
          out.push("\u6700\u8FD1\u4E00\u7248\u672A\u901A\u8FC7\u7684\u6E90\u7801\u5728\u4E0B\u65B9\uFF08\u82E5\u6709\uFF09\uFF0C\u5148\u627E\u51FA\u5B83\u4E3A\u4EC0\u4E48\u6CA1\u8FC7\uFF0C\u518D\u51B3\u5B9A\u600E\u4E48\u6539 \u2014\u2014 \u4E0E\u5B83\u51E0\u4E4E\u76F8\u540C\u7684\u5199\u6CD5\u5DF2\u88AB\u5224\u5B9A\u65E0\u6548\uFF0C\u4E0D\u8981\u518D\u4EA4\u3002");
        }
        return out.join("\n");
      }
      function historyMessages(rec) {
        if (!rec || !rec.lastSource) return [];
        return [
          { role: "assistant", content: String(rec.lastSource) },
          { role: "user", content: `\uFF08\u4E0A\u4E00\u8F6E\u8FD0\u884C\uFF09\u8FD9\u4E00\u7248\u6700\u7EC8\u5224\u51B3\u300C${rec.lastVerdict || "\u672A\u901A\u8FC7"}\u300D\uFF0C\u5DF2\u786E\u8BA4\u65E0\u6548\u3002` }
        ];
      }
      module.exports = {
        MAX_ATTEMPTS,
        verdictDir,
        hashSource,
        loadVerdicts,
        recordVerdict,
        seenHashes,
        seenNormHashes,
        historyHint,
        historyMessages,
        keyFor,
        fileFor
      };
    }
  });

  // lib/ojgate.js
  var require_ojgate = __commonJS({
    "lib/ojgate.js"(exports, module) {
      "use strict";
      init_buffer_global();
      init_process_global();
      var sleep = (ms) => new Promise((r) => setTimeout(r, ms));
      var gates = /* @__PURE__ */ new Map();
      function gateKey(base, cid) {
        return `${String(base || "").replace(/\/+$/, "")}|${cid == null ? "" : cid}`;
      }
      function getGate(key) {
        let g = gates.get(key);
        if (!g) {
          g = { chain: Promise.resolve(), lastAt: 0, pausedUntil: 0, dead: false, deadReason: "" };
          gates.set(key, g);
        }
        return g;
      }
      function resetGate(key) {
        const g = getGate(key);
        g.chain = Promise.resolve();
        g.lastAt = 0;
        g.pausedUntil = 0;
        g.dead = false;
        g.deadReason = "";
      }
      function markDead(key, reason) {
        const g = getGate(key);
        g.dead = true;
        g.deadReason = reason || "\u4F1A\u8BDD\u5DF2\u5931\u6548";
      }
      function pauseGate(key, ms) {
        const g = getGate(key);
        g.pausedUntil = Math.max(g.pausedUntil, Date.now() + Math.max(0, ms || 0));
      }
      async function runThrough(key, cooldownMs, fn) {
        const g = getGate(key);
        const prev = g.chain;
        let release;
        g.chain = new Promise((r) => {
          release = r;
        });
        try {
          await prev;
          const deadErr = () => {
            const e = new Error(g.deadReason || "\u4F1A\u8BDD\u5DF2\u5931\u6548\uFF0C\u8BF7\u91CD\u65B0\u767B\u5F55");
            e.code = "auth-expired";
            return e;
          };
          if (g.dead) throw deadErr();
          const cd = Math.max(0, Number(cooldownMs) || 0);
          const wait = Math.max(0, Math.max(g.lastAt + cd, g.pausedUntil) - Date.now());
          if (wait > 0) await sleep(wait);
          if (g.dead) throw deadErr();
          return await fn();
        } finally {
          g.lastAt = Date.now();
          release();
        }
      }
      function gateState(key) {
        const g = getGate(key);
        return { lastAt: g.lastAt, pausedUntil: g.pausedUntil, dead: g.dead, deadReason: g.deadReason };
      }
      module.exports = { gateKey, getGate, resetGate, markDead, pauseGate, runThrough, gateState };
    }
  });

  // lib/perf.js
  var require_perf = __commonJS({
    "lib/perf.js"(exports, module) {
      "use strict";
      init_buffer_global();
      init_process_global();
      function buildRecord({ base, cid, at, out, items, perfByLabel }) {
        return {
          at: at || (/* @__PURE__ */ new Date()).toISOString(),
          base,
          cid,
          total: items.length,
          ac: out.ac,
          perf: out.perf,
          items: items.map((it) => {
            const label = it.label;
            const list = perfByLabel && typeof perfByLabel.get === "function" ? perfByLabel.get(label) || [] : perfByLabel && perfByLabel[label] || [];
            return {
              label,
              pid: it.pid,
              verdict: it.verdict || "",
              attempts: it.attempts || 1,
              submitMs: it.submitMs || 0,
              verdictMs: it.verdictMs || 0,
              perf: it.perf || null,
              // 最后一次 solve 的 perf
              perfList: list
              // 每次 solve（含重做）的 perf
            };
          })
        };
      }
      module.exports = { buildRecord };
    }
  });

  // lib/verify/types.js
  var require_types = __commonJS({
    "lib/verify/types.js"(exports, module) {
      "use strict";
      init_buffer_global();
      init_process_global();
      var TIER = Object.freeze({ PROOF: "proof", FACT: "fact", GUESS: "guess" });
      var CLASS = Object.freeze({ ASSEMBLE: "assemble", WELLFORMED: "wellformed" });
      var OUTCOME = Object.freeze({ PASS: "pass", FAIL: "fail", UNAVAILABLE: "unavailable" });
      var WHY = Object.freeze({
        NO_CLIENT: "no-client",
        SELF_CHECK_OFF: "self-check-off",
        NO_SAMPLE: "no-sample",
        BAD_SAMPLE: "bad-sample",
        // 抽到的样例明显不可信（混入说明文字）→ 跳过自检放行
        NOT_INVITED: "not-invited",
        TIMEOUT: "timeout",
        HTTP_ERROR: "http-error",
        BUDGET: "budget-exhausted",
        STOPPED: "stopped"
      });
      function makeEvidence(validator, issue) {
        return {
          id: validator.id,
          tier: validator.tier || TIER.GUESS,
          class: issue && issue.class || validator.class || void 0,
          outcome: OUTCOME.FAIL,
          diagnosis: issue && issue.diagnosis || "",
          phase: issue && issue.phase,
          failPhase: issue && issue.failPhase,
          emit: issue && issue.emit || {},
          raw: issue
        };
      }
      module.exports = { TIER, CLASS, OUTCOME, WHY, makeEvidence };
    }
  });

  // lib/verify/engine.js
  var require_engine = __commonJS({
    "lib/verify/engine.js"(exports, module) {
      "use strict";
      init_buffer_global();
      init_process_global();
      var { OUTCOME, makeEvidence } = require_types();
      async function collect(cctx, validators) {
        const evidence = [];
        for (const v of validators) {
          const issue = await v.check(cctx);
          if (issue) {
            const ev = makeEvidence(v, issue);
            evidence.push(ev);
            return { evidence, first: ev };
          }
          evidence.push({
            id: v.id,
            tier: v.tier,
            class: v.class,
            outcome: OUTCOME.PASS,
            diagnosis: "",
            emit: {}
          });
        }
        return { evidence, first: null };
      }
      function toLegacyFailure(ev) {
        if (!ev) return null;
        const base = {
          validator: ev.id,
          failPhase: ev.failPhase || "verify-fail",
          phase: ev.phase,
          diagnosis: ev.diagnosis || "",
          emit: ev.emit || {}
        };
        return Object.assign(base, ev.raw || {});
      }
      module.exports = { collect, toLegacyFailure };
    }
  });

  // lib/verify/validators.js
  var require_validators = __commonJS({
    "lib/verify/validators.js"(exports, module) {
      "use strict";
      init_buffer_global();
      init_process_global();
      var { TIER, CLASS } = require_types();
      var { missingFuncDefs, looksLikeStub } = require_llm();
      function buildValidators(deps) {
        const { isFill, isFunction, braceDeltaOf = () => 0 } = deps;
        const VALIDATORS = [];
        if (isFunction) VALIDATORS.push({
          id: "\u51FD\u6570\u6A21\u5F0F\u542Bmain",
          tier: TIER.FACT,
          class: CLASS.WELLFORMED,
          check(c) {
            return /\bint\s+main\s*\(/.test(c.source || "") ? { phase: "refill", diagnosis: "\u51FD\u6570\u63D0\u4EA4\u6A21\u5F0F\uFF1A\u6A21\u578B\u8F93\u51FA\u4E86 main()\uFF08\u6A21\u677F\u81EA\u5E26 main\uFF0C\u4F1A\u91CD\u5B9A\u4E49\uFF09\uFF0C\u8BF7\u53EA\u8F93\u51FA\u51FD\u6570\u5B9A\u4E49\u672C\u8EAB\u3002", emit: {} } : null;
          }
        });
        if (isFill) VALIDATORS.push({
          id: "\u586B\u7A7A\u683C\u5F0F",
          tier: TIER.FACT,
          class: CLASS.ASSEMBLE,
          check(c) {
            const fillProto = c.fillProto || { blanks: 0, token: "//pdsu-c1" };
            const parsed = c.parsed;
            const raw = String(c.res.text || c.res.code || "").replace(/\s+/g, " ").trim().slice(0, 300);
            if (!parsed || !parsed.ok || !parsed.parts.size) {
              return {
                phase: "refill",
                class: CLASS.ASSEMBLE,
                diagnosis: [
                  parsed && parsed.error || "\u6CA1\u6709\u6210\u5BF9\u7684\u7A7A\u4F4D\u6807\u8BB0\uFF08\u65E2\u6CA1\u6709\u7AD9\u70B9\u6807\u8BB0\uFF0C\u4E5F\u6CA1\u6709 // >>>cN \u7247\u6BB5\uFF09\u3002",
                  raw ? `\u4F60\u4E0A\u4E00\u6B21\u7684\u8F93\u51FA\uFF08\u524D 300 \u5B57\uFF09\uFF1A${raw}
\u2191 \u8FD9\u6BB5\u91CC\u6CA1\u6709\u4EFB\u4F55\u7A7A\u4F4D\u6807\u8BB0\uFF0C\u6240\u4EE5\u6574\u6BB5\u88AB\u62D2\u6536\u3002` : "",
                  `\u8FD9\u9053\u9898\u53EA\u6536 ${fillProto.blanks} \u4E2A\u7A7A\u4F4D\u91CC\u7684\u4EE3\u7801\u3002\u5728\u6A21\u677F\u91CC\u627E\u6BCF\u5904\u6807\u8BB0 ${fillProto.token}\uFF0C\u53EA\u586B\u6807\u8BB0\u4E4B\u95F4\uFF1A`,
                  `    ${fillProto.token}
    \u7A7A\u4F4D\u4EE3\u7801
    ${fillProto.token}`,
                  "\u4E0D\u8981\u8F93\u51FA #include\u3001using namespace\u3001int main()\uFF0C\u4E5F\u4E0D\u8981\u628A\u6A21\u677F\u91CC\u539F\u6709\u7684\u51FD\u6570/\u4EE3\u7801\u6284\u56DE\u6765\u3002"
                ].filter(Boolean).join("\n"),
                emit: { missing: [], preview: raw }
              };
            }
            const realBlanks = fillProto.blanks || 0;
            if (realBlanks > 0 && parsed.parts.size !== realBlanks) {
              return {
                phase: "refill",
                class: CLASS.ASSEMBLE,
                diagnosis: `\u6A21\u677F\u91CC\u6709 ${realBlanks} \u4E2A\u7A7A\u4F4D\uFF08\u6210\u5BF9\u7684 ${fillProto.token} \u6807\u8BB0\uFF09\uFF0C\u4F60\u7ED9\u4E86 ${parsed.parts.size} \u6BB5\u3002\u8BF7\u6309\u6807\u8BB0\u987A\u5E8F\uFF0C\u4E0D\u591A\u4E0D\u5C11\u6B63\u597D ${realBlanks} \u6BB5\uFF0C\u6BCF\u6BB5\uFF1A
    ${fillProto.token}
    \u8BE5\u7A7A\u4F4D\u7684\u4EE3\u7801
    ${fillProto.token}`,
                emit: { missing: [], reason: `\u9898\u9762 ${realBlanks} \u4E2A\u7A7A\u4F4D\uFF0C\u4F60\u7ED9\u4E86 ${parsed.parts.size} \u6BB5` }
              };
            }
            const emptySegs = [...parsed.parts || /* @__PURE__ */ new Map()].filter(([, v]) => !String(v || "").trim()).map(([k]) => `c${k}`);
            if (emptySegs.length) {
              return {
                phase: "refill",
                class: CLASS.WELLFORMED,
                diagnosis: `\u8FD9\u4E9B\u7A7A\u4F4D\u6CA1\u6709\u586B\u4EFB\u4F55\u4EE3\u7801\uFF1A${emptySegs.join("\u3001")}\u3002\u6BCF\u4E2A\u6807\u8BB0\u5BF9\u4E4B\u95F4\u5FC5\u987B\u5199\u4E0A\u8BE5\u7A7A\u4F4D\u7684\u5B9E\u73B0\u4EE3\u7801\uFF0C\u53EA\u4EA4\u7A7A\u6807\u8BB0\u670D\u52A1\u7AEF\u62FC\u51FA\u6765\u5FC5\u662F\u7F16\u8BD1\u9519\u8BEF\u3002`,
                emit: { missing: emptySegs }
              };
            }
            const mkInBody = [...parsed.parts || /* @__PURE__ */ new Map()].filter(([, v]) => /(?:^|\n)\s*(?:\/\/|\/\*)\s*[\w.-]*-c\d+\s*(?:\*\/)?\s*(?=\n|$)/.test(String(v || ""))).map(([k]) => `c${k}`);
            if (mkInBody.length) {
              return {
                phase: "refill",
                class: CLASS.WELLFORMED,
                diagnosis: `\u8FD9\u4E9B\u7A7A\u4F4D\u7684\u5185\u5BB9\u91CC\u6DF7\u8FDB\u4E86\u6807\u8BB0\u884C\uFF1A${mkInBody.join("\u3001")}\u3002\u6807\u8BB0\u53EA\u662F\u7A7A\u4F4D\u7684\u8FB9\u754C\uFF0C\u5185\u5BB9\u91CC\u4E0D\u8981\u518D\u5199 ${fillProto.token}\uFF08\u5199\u4E86\u4F1A\u6807\u8BB0\u7FFB\u500D\u3001\u7A7A\u4F4D\u5207\u9519\u4F4D\uFF09\uFF0C\u53EA\u5199\u4EE3\u7801\u672C\u8EAB\u3002`,
                emit: { missing: mkInBody }
              };
            }
            return null;
          }
        });
        if (isFill) VALIDATORS.push({
          id: "\u7F3A\u51FD\u6570\u5B9A\u4E49",
          tier: TIER.GUESS,
          check(c) {
            const missing = missingFuncDefs(c.tplForCheck, c.source || "");
            if (!missing.length) return null;
            return {
              phase: "refill",
              diagnosis: [
                `\u9898\u9762\u6A21\u677F\uFF08\u6216 main \u91CC\uFF09\u8C03\u7528\u4E86\u8FD9\u4E9B\u51FD\u6570\uFF0C\u4F46\u6574\u4EFD\u6A21\u677F\u90FD\u6CA1\u6709\u5B9A\u4E49\uFF1A${missing.join("\u3001")}\u3002`,
                "\u8FD9\u8BF4\u660E\u672C\u6B21\u7A7A\u4F4D\u8981\u586B\u7684\u662F\u5B8C\u6574\u7684\u51FD\u6570\u5B9A\u4E49\uFF0C\u4E0D\u80FD\u53EA\u5199\u51FD\u6570\u4F53\u91CC\u7684\u8BED\u53E5\u3002",
                "\u5FC5\u987B\u5E26\u4E0A\uFF1A\u8FD4\u56DE\u7C7B\u578B + \u51FD\u6570\u540D + \u53C2\u6570\u8868 + \u5927\u62EC\u53F7\uFF0C\u5F62\u5982",
                "    bool Judge(char a[], SqStack &S)",
                "    {",
                "        ... \u51FD\u6570\u4F53 ...",
                "    }"
              ].join("\n"),
              emit: { missing, preview: (c.source || "").slice(0, 200) }
            };
          }
        });
        if (isFill) VALIDATORS.push({
          id: "\u82B1\u62EC\u53F7\u914D\u5E73",
          tier: TIER.FACT,
          class: CLASS.WELLFORMED,
          check(c) {
            const bad = [];
            for (const [idx, body] of c.parts || /* @__PURE__ */ new Map()) {
              const d = braceDeltaOf(body);
              if (d !== 0) bad.push(`\u7B2C ${idx} \u6BB5\uFF08{ \u6BD4 } ${d > 0 ? "\u591A" : "\u5C11"} ${Math.abs(d)} \u4E2A\uFF09`);
            }
            if (!bad.length) return null;
            return {
              phase: "brace-retry",
              failPhase: "brace-fail",
              diagnosis: [
                `\u4EE5\u4E0B\u7A7A\u4F4D\u7684\u82B1\u62EC\u53F7\u6CA1\u6709\u914D\u5E73\uFF1A${bad.join("\uFF1B")}\u3002`,
                "\u6A21\u677F\u5728\u6BCF\u4E2A\u7A7A\u4F4D\u540E\u9762\u81EA\u5E26\u4E00\u4E2A\u95ED\u5408 }\uFF0C\u6240\u4EE5\u4F60\u5199\u7684 { \u548C } \u5FC5\u987B\u81EA\u5DF1\u4E00\u4E00\u5BF9\u4E0A\uFF1A",
                '\u591A\u5199\u4E00\u4E2A { \u4F1A\u5403\u6389\u6A21\u677F\u7684 }\uFF0C\u5C11\u5199\u4E00\u4E2A } \u4F1A\u63D0\u524D\u95ED\u5408\u5916\u5C42\u51FD\u6570\uFF0C\u7F16\u8BD1\u5668\u90FD\u4F1A\u62A5"\u51FD\u6570\u4F53\u4E0D\u95ED\u5408"\u3002',
                "\u8BF7\u9010\u6BB5\u68C0\u67E5\u62EC\u53F7\uFF08\u6CE8\u610F if/for/while \u7684 { \u90FD\u8981\u6709\u5BF9\u5E94\u7684 }\uFF09\uFF0C\u4FEE\u6B63\u540E\u91CD\u65B0\u8F93\u51FA\u5168\u90E8\u7A7A\u4F4D\u3002"
              ].join("\n"),
              emit: { detail: bad.join("\uFF1B") }
            };
          }
        });
        VALIDATORS.push({
          id: "\u6E90\u7801\u4E3A\u7A7A",
          tier: TIER.FACT,
          class: CLASS.ASSEMBLE,
          check(c) {
            if (String(c.source || "").trim()) return null;
            return {
              phase: "refill",
              diagnosis: isFill ? "\u62FC\u88C5\u540E\u6CA1\u6709\u6709\u6548\u5185\u5BB9\uFF1A\u7247\u6BB5\u5168\u662F\u6A21\u677F\u5185\u5BB9\uFF08#include / main / \u539F\u6709\u51FD\u6570\uFF09\uFF0C\u8BF7\u53EA\u8F93\u51FA\u7A7A\u4F4D\u6807\u8BB0\u4E4B\u95F4\u8BE5\u586B\u7684\u4EE3\u7801\u3002" : isFunction ? "\u51FD\u6570\u63D0\u4EA4\u6A21\u5F0F\uFF1A\u6CA1\u6709\u62FF\u5230\u51FD\u6570\u5B9A\u4E49\uFF0C\u8BF7\u8F93\u51FA\u5B8C\u6574\u7684\u51FD\u6570\u5B9A\u4E49\uFF08\u4E0D\u8981\u5E26 main / #include\uFF09\u3002" : "\u6A21\u578B\u6CA1\u6709\u8FD4\u56DE\u53EF\u7528\u4EE3\u7801\uFF0C\u8BF7\u8F93\u51FA\u5B8C\u6574\u53EF\u7F16\u8BD1\u7684 C++ \u6E90\u7801\u3002",
              emit: { missing: [], reason: "\u6E90\u7801\u4E3A\u7A7A" }
            };
          }
        });
        VALIDATORS.push({
          id: "\u7A7A\u58F3\u4EE3\u7801",
          tier: TIER.GUESS,
          check(c) {
            const stub = looksLikeStub(c.source || "");
            if (!stub) return null;
            return {
              phase: "stub-retry",
              diagnosis: `\u8F93\u51FA\u7591\u4F3C\u7A7A\u58F3\uFF1A${stub}\u3002\u8BF7\u5199\u51FA\u771F\u6B63\u7684\u89E3\u9898\u601D\u8DEF\u4E0E\u5B9E\u73B0\uFF0C\u4E0D\u8981\u7528\u5360\u4F4D\u8F93\u51FA\u7CCA\u5F04\u3002`,
              emit: {}
            };
          }
        });
        return VALIDATORS;
      }
      module.exports = { buildValidators };
    }
  });

  // lib/verify/collect.js
  var require_collect = __commonJS({
    "lib/verify/collect.js"(exports, module) {
      "use strict";
      init_buffer_global();
      init_process_global();
      var { TIER, CLASS, OUTCOME, makeEvidence } = require_types();
      var pass = (v) => ({ id: v.id, tier: v.tier, class: v.class, outcome: OUTCOME.PASS, emit: {} });
      async function collect(cctx, validators, { port = null, sample = null, policy = null } = {}) {
        const facts = [], guesses = [];
        for (const v of validators.filter((v2) => v2.tier === TIER.FACT && v2.class === CLASS.ASSEMBLE)) {
          const issue = await v.check(cctx);
          facts.push(issue ? makeEvidence(v, issue) : pass(v));
        }
        const assembleFail = facts.find((f) => f.outcome === OUTCOME.FAIL && f.class === CLASS.ASSEMBLE);
        if (assembleFail) {
          return {
            assembleFailed: true,
            facts,
            guesses,
            proof: { id: "\u6837\u4F8B\u81EA\u68C0", tier: TIER.PROOF, outcome: OUTCOME.UNAVAILABLE, why: "not-assemblable" }
          };
        }
        let proof;
        if (!port || !port.available()) {
          proof = { id: "\u6837\u4F8B\u81EA\u68C0", tier: TIER.PROOF, outcome: OUTCOME.UNAVAILABLE, why: "no-client" };
        } else {
          proof = await port.judge({ cctx, sample });
        }
        const decided = proof && (proof.outcome === OUTCOME.PASS || proof.outcome === OUTCOME.FAIL);
        const wantContradiction = !!(policy && policy.onContradiction === "block");
        if (decided && !wantContradiction) {
          return { assembleFailed: false, facts, guesses, proof };
        }
        for (const v of validators.filter((v2) => v2.tier === TIER.FACT && v2.class !== CLASS.ASSEMBLE)) {
          const issue = await v.check(cctx);
          facts.push(issue ? makeEvidence(v, issue) : pass(v));
        }
        for (const v of validators.filter((v2) => v2.tier === TIER.GUESS)) {
          const issue = await v.check(cctx);
          guesses.push(issue ? makeEvidence(v, issue) : pass(v));
        }
        return { assembleFailed: false, facts, guesses, proof };
      }
      module.exports = { collect };
    }
  });

  // lib/verify/arbiter.js
  var require_arbiter = __commonJS({
    "lib/verify/arbiter.js"(exports, module) {
      "use strict";
      init_buffer_global();
      init_process_global();
      var { OUTCOME, TIER } = require_types();
      var oracleOf = (proof) => {
        if (!proof) return { status: "unavailable", why: "no-client" };
        if (proof.outcome === OUTCOME.PASS) return { status: "pass" };
        if (proof.outcome === OUTCOME.FAIL) return { status: "fail", why: proof.why || "verdict" };
        return { status: "unavailable", why: proof.why || "unknown" };
      };
      var reasonOf = (ev) => ({
        id: ev.id,
        tier: ev.tier,
        diagnosis: ev.diagnosis || "",
        phase: ev.phase,
        failPhase: ev.failPhase,
        emit: ev.emit || {},
        raw: ev.raw
      });
      function createArbiterPolicy(opts = {}) {
        return {
          whenNoProof: opts.whenNoProof === "block" ? "block" : "allow",
          onContradiction: opts.onContradiction === "block" ? "block" : "submit",
          maxGuessAdvice: opts.maxGuessAdvice == null ? 1 : Math.max(0, Math.floor(Number(opts.maxGuessAdvice)))
        };
      }
      function arbitrate(collected, budget, policy) {
        const { proof, facts, guesses, assembleFailed } = collected;
        const oracle = oracleOf(proof);
        const factsFail = (facts || []).filter((f) => f.outcome === OUTCOME.FAIL);
        const guessFail = (guesses || []).filter((g) => g.outcome === OUTCOME.FAIL);
        if (assembleFailed) return gate(factsFail[0], oracle);
        if (proof && proof.outcome === OUTCOME.FAIL) return gate(proof, oracle);
        if (proof && proof.outcome === OUTCOME.PASS) {
          if (factsFail.length && policy.onContradiction === "block") return gate(factsFail[0], oracle);
          const overruled = [...factsFail.map((f) => f.id), ...guessFail.map((g) => g.id)];
          return {
            action: "submit",
            oracle,
            overruled,
            contradiction: factsFail.map((f) => f.id),
            unverified: false,
            reason: null
          };
        }
        if (factsFail.length) return gate(factsFail[0], oracle);
        if (guessFail.length && budget.adviceLeft() && budget.roundsLeft()) {
          budget.chargeRound();
          budget.chargeAdvice();
          return { action: "retry", oracle, overruled: [], contradiction: [], advice: true, reason: reasonOf(guessFail[0]) };
        }
        if (policy.whenNoProof === "block") {
          return {
            action: "abort",
            oracle,
            overruled: [],
            contradiction: [],
            unverified: true,
            reason: { id: "\u672A\u9A8C\u8BC1", tier: TIER.PROOF, diagnosis: "\u771F\u7F16\u8BD1\u4E0D\u53EF\u7528\uFF0C\u6309\u4E25\u683C\u7B56\u7565\u62E6\u4E0B\u672A\u63D0\u4EA4", why: oracle.why }
          };
        }
        return { action: "submit", oracle, overruled: [], contradiction: [], unverified: true, reason: null };
        function gate(ev, o) {
          if (!ev) return { action: "submit", oracle: o, overruled: [], contradiction: [], unverified: true, reason: null };
          if (budget.roundsLeft()) {
            budget.chargeRound();
            return { action: "retry", oracle: o, overruled: [], contradiction: [], reason: reasonOf(ev) };
          }
          return { action: "abort", oracle: o, overruled: [], contradiction: [], reason: reasonOf(ev) };
        }
      }
      module.exports = { arbitrate, createArbiterPolicy };
    }
  });

  // lib/ceparse.js
  var require_ceparse = __commonJS({
    "lib/ceparse.js"(exports, module) {
      "use strict";
      init_buffer_global();
      init_process_global();
      var PATTERNS = [
        /[‘'`]([A-Za-z_]\w*)[’'`]\s+was not declared in this scope/i,
        /[‘'`]([A-Za-z_]\w*)[’'`]\s+has not been declared/i,
        /unknown type name\s+[‘'`]([A-Za-z_]\w*)[’'`]/i,
        /use of undeclared identifier\s+[‘'`]([A-Za-z_]\w*)[’'`]/i,
        /[‘'`]([A-Za-z_]\w*)[’'`]\s+does not name a type/i,
        /[‘'`]([A-Za-z_]\w*)[’'`]\s+is not a member of/i
      ];
      function extractUndeclared(text, limit = 8) {
        const s = String(text || "");
        const out = [];
        for (const re of PATTERNS) {
          const g = new RegExp(re.source, re.flags.includes("g") ? re.flags : re.flags + "g");
          let m;
          while ((m = g.exec(s)) && out.length < limit) {
            if (!out.includes(m[1])) out.push(m[1]);
          }
        }
        return out;
      }
      module.exports = { extractUndeclared };
    }
  });

  // lib/verify/ojport.js
  var require_ojport = __commonJS({
    "lib/verify/ojport.js"(exports, module) {
      "use strict";
      init_buffer_global();
      init_process_global();
      var { OUTCOME, WHY } = require_types();
      var { normalizeSampleOutput } = require_llm();
      var { extractUndeclared } = require_ceparse();
      var un = (why, error) => ({ id: "\u6837\u4F8B\u81EA\u68C0", tier: "proof", outcome: OUTCOME.UNAVAILABLE, why, error });
      var PROSE_RE = /[\u4e00-\u9fa5]/;
      function sampleLooksUnreliable(sample) {
        if (!sample) return null;
        if (PROSE_RE.test(String(sample.output || ""))) return "\u6837\u4F8B\u8F93\u51FA\u91CC\u51FA\u73B0\u4E2D\u6587\uFF0C\u7591\u4F3C\u628A\u9898\u9762\u8BF4\u660E\u7B97\u8FDB\u4E86\u671F\u671B\u8F93\u51FA";
        if (PROSE_RE.test(String(sample.input || ""))) return "\u6837\u4F8B\u8F93\u5165\u91CC\u51FA\u73B0\u4E2D\u6587\uFF0C\u7591\u4F3C\u628A\u9898\u9762\u8BF4\u660E\u7B97\u8FDB\u4E86\u6837\u4F8B";
        return null;
      }
      function diffHint(got, want) {
        const g = String(got || ""), w = String(want || "");
        if (g === w) return null;
        let i = 0;
        while (i < g.length && i < w.length && g[i] === w[i]) i++;
        const before = g.slice(0, i);
        const line = before.split("\n").length;
        const col = i - before.lastIndexOf("\n");
        return {
          at: i,
          line,
          col,
          gotCtx: g.slice(Math.max(0, i - 30), i + 50),
          wantCtx: w.slice(Math.max(0, i - 30), i + 50)
        };
      }
      function createOjPort(client, { target = null, emit = () => {
      }, onProof = () => {
      } } = {}) {
        return {
          available: () => !!(client && typeof client.testRun === "function"),
          /** @returns Evidence：pass / fail（带诊断）/ unavailable（带 why） */
          async judge({ cctx, sample }) {
            if (!sample) return un(WHY.NO_SAMPLE);
            const unreliable = sampleLooksUnreliable(sample);
            if (unreliable) {
              emit("solve", { target, phase: "samplecheck-skip", error: `${unreliable}\uFF0C\u5DF2\u8DF3\u8FC7\u6837\u4F8B\u81EA\u68C0\u653E\u884C` });
              return un(WHY.BAD_SAMPLE, unreliable);
            }
            if (cctx && cctx.shouldStop && cctx.shouldStop()) return un(WHY.STOPPED);
            emit("solve", { target, phase: "samplecheck-start", chars: String(cctx.source || "").length, via: "testrun" });
            let tr;
            onProof();
            try {
              tr = await client.testRun({
                pid: target.pid,
                source: cctx.source,
                language: 1,
                scope: cctx.scope,
                fillMode: cctx.isFill ? "auto" : "none",
                input: sample.input,
                out: sample.output
              });
            } catch (e) {
              const msg = e && e.message || String(e);
              emit("solve", { target, phase: "samplecheck-skip", error: msg });
              return un(WHY.HTTP_ERROR, msg);
            }
            if (!tr || !tr.ok) {
              const why = ((client && client.site || {}).text || require_site().getSite().text).notInvited.test(String(tr && tr.raw || "")) ? WHY.NOT_INVITED : WHY.HTTP_ERROR;
              emit("solve", { target, phase: "samplecheck-skip", error: tr && tr.error || "Test Run \u672A\u53D7\u7406" });
              return un(why, tr && tr.error || "Test Run \u672A\u53D7\u7406");
            }
            const verdict = await client.pollVerdict(tr.solutionId);
            if (!verdict || !verdict.done) {
              emit("solve", { target, phase: "samplecheck-skip", error: "\u5224\u51B3\u8F6E\u8BE2\u8D85\u65F6" });
              return un(WHY.TIMEOUT);
            }
            const out = await client.fetchRunOutput(tr.solutionId);
            const realText = String(out && out.text || "").replace(/\r\n/g, "\n");
            if (verdict.code === 11) {
              emit("solve", { target, phase: "samplecheck-ce", chars: realText.length });
              const syms = extractUndeclared(realText);
              return {
                id: "\u6837\u4F8B\u81EA\u68C0",
                tier: "proof",
                outcome: OUTCOME.FAIL,
                phase: "samplecheck-retry",
                failPhase: "samplecheck-fail",
                diagnosis: [
                  "\u4F60\u7684\u4EE3\u7801\u6CA1\u6709\u901A\u8FC7\u7F16\u8BD1\uFF08OJ\u300C\u6D4B\u8BD5\u8FD0\u884C\u300D\u771F\u5B9E g++ \u62A5\u9519\uFF0C\u5DF2\u62E6\u4E0B\u672A\u63D0\u4EA4\uFF09\uFF1A",
                  "```",
                  realText || "(\u7F16\u8BD1\u5668\u672A\u8FD4\u56DE\u8BE6\u60C5)",
                  "```",
                  syms.length ? `\u7F16\u8BD1\u5668\u70B9\u540D\u7F3A\u5C11\u8FD9\u4E9B\u540D\u5B57\uFF1A${syms.join("\u3001")}\u3002\u5982\u679C\u5B83\u4EEC\u5728\u6A21\u677F\u91CC\u88AB\u8C03\u7528\u8FC7\uFF0C\u5BF9\u5E94\u7A7A\u4F4D\u8981\u8865**\u5B8C\u6574\u7684\u51FD\u6570/\u7C7B\u578B\u5B9A\u4E49**\u3002` : "",
                  "\u8BF7\u6309\u62A5\u9519\u7684\u6587\u4EF6/\u884C\u53F7\u4FEE\u6B63\u4EE3\u7801\uFF08\u5E38\u89C1\uFF1A\u6F0F\u5206\u53F7/\u62EC\u53F7\u3001\u7C7B\u578B\u4E0D\u5339\u914D\u3001\u5728\u51FD\u6570\u91CC\u53C8\u5B9A\u4E49\u51FD\u6570\u3001\u5934\u6587\u4EF6\u5199\u9519\uFF09\uFF0C\u91CD\u65B0\u8F93\u51FA\u5168\u90E8\u5185\u5BB9\u3002"
                ].filter(Boolean).join("\n"),
                emit: { ce: String(realText).slice(0, 300), undeclared: syms }
              };
            }
            if (!out || !out.ok) {
              emit("solve", { target, phase: "samplecheck-skip", error: `\u53D6\u8F93\u51FA\u5931\u8D25 HTTP ${out && out.http || "?"}` });
              return un(WHY.HTTP_ERROR);
            }
            const want = normalizeSampleOutput(sample.output);
            const got = normalizeSampleOutput(realText);
            const same = got === want;
            const diff = same ? null : diffHint(got, want);
            emit("solve", {
              target,
              phase: "samplecheck",
              ok: same,
              conclusive: true,
              via: "testrun",
              verdict: verdict.code,
              got: String(realText).slice(0, 600),
              want: String(want).slice(0, 600),
              diffAt: diff ? { at: diff.at, line: diff.line, col: diff.col } : null
            });
            if (same) return { id: "\u6837\u4F8B\u81EA\u68C0", tier: "proof", outcome: OUTCOME.PASS };
            return {
              id: "\u6837\u4F8B\u81EA\u68C0",
              tier: "proof",
              outcome: OUTCOME.FAIL,
              phase: "samplecheck-retry",
              failPhase: "samplecheck-fail",
              diagnosis: [
                "\u6837\u4F8B\u8DD1\u4E0D\u8FC7\uFF08OJ\u300C\u6D4B\u8BD5\u8FD0\u884C\u300D\u771F\u7F16\u8BD1\u771F\u8DD1\u7684\u7ED3\u679C\uFF0C\u8FD9\u6837\u4EA4\u4E0A\u53BB\u5FC5\u9519\uFF09\uFF1A\u7A0B\u5E8F\u5B9E\u9645\u8F93\u51FA\u662F\uFF1A",
                "```",
                realText || "(\u7A7A\u8F93\u51FA)",
                "```",
                "\u800C\u9898\u9762\u8981\u6C42\u7684\u6837\u4F8B\u8F93\u51FA\u662F\uFF1A",
                "```",
                want,
                "```",
                diff ? `\u9996\u4E2A\u5DEE\u5F02\uFF1A\u7B2C ${diff.line} \u884C\u7B2C ${diff.col} \u5217\uFF08\u6574\u6BB5\u7B2C ${diff.at + 1} \u4E2A\u5B57\u7B26\uFF09\uFF1B\u5B9E\u9645\u9644\u8FD1\u300C${diff.gotCtx.replace(/\n/g, "\u23CE")}\u300D\uFF0C\u671F\u671B\u9644\u8FD1\u300C${diff.wantCtx.replace(/\n/g, "\u23CE")}\u300D\u3002` : "",
                "\u8BF7\u9010\u5B57\u7B26\u5BF9\u7167\uFF08\u987A\u5E8F / \u5927\u5C0F\u5199 / \u5206\u9694\u7B26 / \u7A7A\u683C / \u6362\u884C\u90FD\u8981\u4E00\u81F4\uFF09\uFF0C\u627E\u51FA\u5DEE\u5F02\u5E76\u4FEE\u6B63\u3002",
                "\u5982\u679C\u5DEE\u7684\u662F\u6570\u503C\u6216\u987A\u5E8F\uFF0C\u8BF4\u660E\u7B97\u6CD5\u6216\u4E0B\u6807\u65B9\u5411\u9519\u4E86\uFF08\u4F8B\u5982\u6307\u9488\u8BE5\u5148\u79FB\u518D\u53D6\u503C\u3001",
                "\u8BE5\u5F80\u5C0F\u4E0B\u6807\u8D70\u5374\u8D70\u4E86\u5927\u4E0B\u6807\u3001\u67D0\u4E2A\u4F4D\u7F6E\u4ECE\u6CA1\u88AB\u5199\u5165\u8FC7\uFF09\uFF0C\u8981\u6539\u903B\u8F91\u800C\u4E0D\u662F\u6539\u6253\u5370\u3002"
              ].filter(Boolean).join("\n"),
              emit: {
                got: String(realText).slice(0, 300),
                want: String(want).slice(0, 300),
                diffAt: diff ? diff.at : null
              }
            };
          }
        };
      }
      module.exports = { createOjPort, diffHint, sampleLooksUnreliable };
    }
  });

  // lib/verify/budget.js
  var require_budget = __commonJS({
    "lib/verify/budget.js"(exports, module) {
      "use strict";
      init_buffer_global();
      init_process_global();
      function createBudget(opts = {}) {
        const maxRounds = Math.max(0, Math.floor(Number(opts.maxRounds == null ? 5 : opts.maxRounds)));
        const maxTokens = Number(opts.maxTokens) || 0;
        const maxGuessAdvice = Math.max(0, Math.floor(Number(opts.maxGuessAdvice == null ? 1 : opts.maxGuessAdvice)));
        const used = { rounds: 0, advice: 0, tokens: 0 };
        return {
          maxRounds,
          maxTokens,
          maxGuessAdvice,
          used,
          roundsLeft: () => used.rounds < maxRounds,
          adviceLeft: () => used.advice < maxGuessAdvice,
          tokensExceeded: () => maxTokens > 0 && used.tokens >= maxTokens,
          chargeRound() {
            used.rounds++;
          },
          chargeAdvice() {
            used.advice++;
          },
          chargeTokens(n) {
            used.tokens += Number(n) || 0;
            return !this.tokensExceeded();
          }
        };
      }
      module.exports = { createBudget };
    }
  });

  // lib/ojcore.js
  var require_ojcore = __commonJS({
    "lib/ojcore.js"(exports, module) {
      "use strict";
      init_buffer_global();
      init_process_global();
      var http = require_http();
      var https = require_https();
      var crypto = require_crypto();
      var {
        buildUserPrompt,
        DEFAULT_SYSTEM,
        FILL_SYSTEM,
        FUNCTION_SYSTEM,
        buildFunctionUserPrompt,
        detectFillTask,
        parseFillAnswer,
        buildFillSubmission,
        buildFillUserPrompt,
        looksLikeStub,
        countStatementBlanks,
        detectFillProtocol,
        markerTokenOfLine,
        analyzeSubmissionFormat,
        extractCode,
        missingFuncDefs,
        extractSamples,
        composeFullProgram,
        normalizeSampleOutput,
        extractRunOutput,
        SAMPLE_CHECK_SYSTEM,
        buildSampleCheckPrompt
      } = require_llm();
      var { retryFeedback } = require_retry();
      var memory = require_memory();
      var gate = require_ojgate();
      var perfLog = require_perf();
      var { getSite } = require_site();
      var SITE = getSite();
      var { hashNorm } = require_srcnorm();
      var nodeFs = (() => {
        try {
          return require_fs_stub();
        } catch (e) {
          return null;
        }
      })();
      var { toLegacyFailure } = require_engine();
      var { buildValidators } = require_validators();
      var { collect } = require_collect();
      var { arbitrate, createArbiterPolicy } = require_arbiter();
      var { createOjPort } = require_ojport();
      var { createBudget } = require_budget();
      var UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36";
      var VERDICT = SITE.verdicts;
      var FINAL_RESULTS = new Set(SITE.finalResults);
      var AC = SITE.codes.AC;
      var sleep = (ms) => new Promise((r) => setTimeout(r, ms));
      function normalizeGapMs(value, fallback = 2500) {
        if (value === null || value === void 0 || String(value).trim() === "") return fallback;
        const n = Number(value);
        if (!Number.isFinite(n) || n < 0) return fallback;
        return Math.min(n, 36e5);
      }
      function parseIntervalMs(input) {
        if (input === null || input === void 0) return null;
        const s = String(input).trim().replace(/[\s，,]+/g, "");
        if (s === "") return null;
        if (/^\d+(?:\.\d+)?$/.test(s)) {
          const n = Number(s);
          return Number.isFinite(n) && n >= 0 ? n : null;
        }
        const colon = s.match(/^(\d+):(\d{1,2})(?::(\d{1,2}))?$/);
        if (colon) {
          const h = colon[3] !== void 0 ? Number(colon[1]) : 0;
          const m2 = colon[3] !== void 0 ? Number(colon[2]) : Number(colon[1]);
          const sec = colon[3] !== void 0 ? Number(colon[3]) : Number(colon[2]);
          if (sec > 59) return null;
          return h * 36e5 + m2 * 6e4 + sec * 1e3;
        }
        const re = /(\d+(?:\.\d+)?)(小时|分钟|时|分|h|m|秒|s)/gi;
        let total = 0, matched = false;
        let m;
        while (m = re.exec(s)) {
          const n = Number(m[1]);
          if (!Number.isFinite(n)) return null;
          const u = m[2].toLowerCase();
          if (u === "\u5C0F\u65F6" || u === "\u65F6" || u === "h") total += n * 36e5;
          else if (u === "\u5206\u949F" || u === "\u5206" || u === "m") total += n * 6e4;
          else total += n * 1e3;
          matched = true;
        }
        return matched && Number.isFinite(total) && total >= 0 ? Math.round(total) : null;
      }
      function formatInterval(value) {
        const n = normalizeGapMs(value, 2500);
        if (n === 0) return "0";
        if (n < 1e3) return `${n}\u6BEB\u79D2`;
        if (n < 6e4) return `${+(n / 1e3).toFixed(2)}\u79D2`;
        const min = Math.floor(n / 6e4);
        const sec = +(n % 6e4 / 1e3).toFixed(2);
        return sec ? `${min}\u5206${sec}\u79D2` : `${min}\u5206`;
      }
      var verdictOf = (code) => code === null || code === void 0 ? "\u672A\u77E5" : VERDICT[code] || `\u7801${code}`;
      var isFinal = (code) => code !== null && code !== void 0 && FINAL_RESULTS.has(code);
      var agents = {
        "http:": new http.Agent({ keepAlive: true, maxSockets: 4 }),
        "https:": new https.Agent({ keepAlive: true, maxSockets: 4 })
      };
      async function request(method, url, opts = {}) {
        const { headers = {}, body = null, retry: retry2 = 2, timeoutMs = 2e4 } = opts;
        const u = new URL(url);
        const mod = u.protocol === "https:" ? https : http;
        const payload = body === null || body === void 0 ? null : Buffer2.isBuffer(body) ? body : Buffer2.from(String(body), "utf8");
        const h = Object.assign({ "User-Agent": UA }, headers);
        if (payload) {
          h["Content-Type"] = h["Content-Type"] || "application/x-www-form-urlencoded";
          h["Content-Length"] = payload.length;
        }
        const once = () => new Promise((resolve) => {
          const r = mod.request({
            hostname: u.hostname,
            port: u.port || (u.protocol === "https:" ? 443 : 80),
            path: u.pathname + u.search,
            method,
            headers: h,
            agent: agents[u.protocol]
          }, (res) => {
            const chunks = [];
            res.on("data", (c) => chunks.push(c));
            res.on("end", () => resolve({
              status: res.statusCode,
              headers: res.headers,
              body: Buffer2.concat(chunks).toString("utf8")
            }));
          });
          r.on("error", (e) => resolve({ status: 0, headers: {}, body: "", error: e.message }));
          r.setTimeout(timeoutMs, () => r.destroy(new Error(`\u8BF7\u6C42\u8D85\u65F6(${timeoutMs}ms)`)));
          if (payload) r.write(payload);
          r.end();
        });
        let last = { status: 0, headers: {}, body: "", error: "unknown" };
        const tries = Math.max(1, (retry2 | 0) + 1);
        for (let attempt = 1; attempt <= tries; attempt++) {
          last = await once();
          const ok = last.status >= 200 && last.status < 400;
          if (ok) break;
          if (last.status === 429) {
            if (attempt >= tries) break;
            const ra = parseInt(last.headers && last.headers["retry-after"], 10);
            await sleep(Number.isFinite(ra) ? Math.min(5e3, ra * 1e3) : Math.min(5e3, 800 * attempt));
            continue;
          }
          if (last.status >= 400 && last.status < 500) break;
          if (attempt < tries) await sleep(400 * attempt);
        }
        return last;
      }
      var ACE_KEY = process.env.OJ_ACE_KEY || "ace_oj0123456789:;<=>?@ABCDEFGHI";
      var ACE_IV = process.env.OJ_ACE_IV || "ace_oj0123456789";
      function makeAceKey(cookieStr, ts = Date.now()) {
        const key = Buffer2.from(ACE_KEY, "utf8");
        const iv = Buffer2.from(ACE_IV, "utf8");
        const cipher = crypto.createCipheriv("aes-256-cbc", key, iv);
        return Buffer2.concat([cipher.update(cookieStr + ts, "utf8"), cipher.final()]).toString("base64");
      }
      function encodeSource(src, mode = "raw") {
        const clean = String(src).replace(/^\uFEFF/, "");
        return mode === "raw" ? clean : Buffer2.from(clean, "utf8").toString("base64");
      }
      function braceDeltaOf(text) {
        const s = String(text || "").replace(/'(?:\\.|[^'\\])*'/g, "''").replace(/"(?:\\.|[^"\\])*"/g, '""').replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/[^\n]*/g, "");
        return (s.match(/\{/g) || []).length - (s.match(/\}/g) || []).length;
      }
      function checkFillSource(src) {
        const clean = String(src || "").replace(/^\uFEFF/, "");
        if (!clean.trim()) return { ok: false, hasMarkers: false, blocks: [], markers: [], problems: ["\u6E90\u7801\u4E3A\u7A7A"] };
        const counts = /* @__PURE__ */ new Map();
        const stack = [];
        const markLines = /* @__PURE__ */ new Map();
        const lines = clean.split(/\r?\n/);
        lines.forEach((ln, i) => {
          const tok = markerTokenOfLine(ln);
          if (!tok) return;
          counts.set(tok, (counts.get(tok) || 0) + 1);
          if (stack.length && stack[stack.length - 1] === tok) stack.pop();
          else stack.push(tok);
          if (!markLines.has(tok)) markLines.set(tok, []);
          markLines.get(tok).push(i);
        });
        const problems = [];
        for (const [tok, c] of counts) if (c % 2 !== 0) problems.push(`${tok} \u51FA\u73B0 ${c} \u6B21\uFF0C\u5FC5\u987B\u6210\u5BF9`);
        if (stack.length) problems.push(`\u6807\u8BB0\u672A\u95ED\u5408\uFF1A${stack.join("\u3001")}`);
        for (const [tok, idxs] of markLines) {
          for (let k = 0; k + 1 < idxs.length; k += 2) {
            const body = lines.slice(idxs[k] + 1, idxs[k + 1]).join("\n");
            if (!body.trim()) {
              problems.push(`${tok} \u7B2C ${k / 2 + 1} \u6BB5\u662F\u7A7A\u7684\uFF1A\u6807\u8BB0\u4E4B\u95F4\u5FC5\u987B\u586B\u4E0A\u8BE5\u7A7A\u4F4D\u7684\u4EE3\u7801`);
              continue;
            }
            const d = braceDeltaOf(body);
            if (d !== 0) problems.push(
              `${tok} \u7B2C ${k / 2 + 1} \u6BB5\u82B1\u62EC\u53F7\u4E0D\u914D\u5E73\uFF1A{ \u6BD4 } ${d > 0 ? "\u591A" : "\u5C11"} ${Math.abs(d)} \u4E2A\uFF08\u4F1A${d > 0 ? "\u5403\u6389\u6A21\u677F\u81EA\u5E26\u7684\u95ED\u5408 }" : "\u63D0\u524D\u95ED\u5408\u5916\u5C42\u51FD\u6570"}\uFF0C\u5BFC\u81F4\u5916\u5C42\u51FD\u6570\u4F53\u4E0D\u95ED\u5408\uFF09`
            );
          }
        }
        if (/^\s*#\s*include\b/m.test(clean)) problems.push("\u542B #include\uFF1A\u586B\u7A7A\u9898\u53EA\u9700\u63D0\u4EA4\u6807\u8BB0\u5185\u7684\u51FD\u6570\u4F53");
        if (/\bint\s+main\s*\(/.test(clean)) problems.push("\u542B main()\uFF1A\u6A21\u677F\u81EA\u5E26 main\uFF0C\u91CD\u590D\u5B9A\u4E49\u5FC5\u9519");
        const markers = [...counts.keys()];
        return { ok: problems.length === 0, hasMarkers: counts.size > 0, blocks: markers, markers, problems };
      }
      function fillifySource(src, mode = "auto", proto) {
        const info = checkFillSource(src);
        const clean = String(src).replace(/^\uFEFF/, "").replace(/\s+$/, "");
        if (mode === "none" || info.hasMarkers) return { source: clean, info, wrapped: false, warned: false };
        if (!proto || typeof proto.render !== "function") {
          return { source: clean, info, wrapped: false, warned: true, marker: "" };
        }
        const mk = proto.render(1);
        return { source: `${mk}
${clean}
${mk}`, info, wrapped: true, warned: true, marker: mk };
      }
      function parseStatus(html) {
        const rows = [];
        for (const rowHtml of String(html).match(/<tr[\s\S]*?<\/tr>/gi) || []) {
          if (/<th[\s>]/i.test(rowHtml)) continue;
          const tds = rowHtml.match(/<td[\s\S]*?<\/td>/gi) || [];
          if (tds.length < 4) continue;
          const text = (td) => td.replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ").replace(/\s+/g, " ").trim();
          const idM = tds[0].match(/(\d{4,})/);
          if (!idM) continue;
          const resM = tds[3].match(SITE.selectors.resultAttr);
          const pidM = rowHtml.match(/pid=(-?\d+)/i);
          const code = resM ? parseInt(resM[1], 10) : null;
          rows.push({
            id: parseInt(idM[1], 10),
            user: text(tds[1]),
            pid: pidM ? Math.abs(parseInt(pidM[1], 10)) : null,
            result: code,
            verdict: verdictOf(code),
            verdictText: text(tds[3]).replace(/\s*\d+$/, "").trim(),
            memory: text(tds[4]),
            time: text(tds[5]),
            lang: text(tds[6]),
            len: text(tds[7]),
            when: text(tds[8]) || "",
            isFinal: isFinal(code)
          });
        }
        return rows;
      }
      function htmlToText(html) {
        let s = String(html || "");
        s = s.replace(/<script[\s\S]*?<\/script>/gi, " ").replace(/<style[\s\S]*?<\/style>/gi, " ").replace(/<!--[\s\S]*?-->/g, " ").replace(/<br\s*\/?>/gi, "\n").replace(/<\/(p|div|tr|li|h[1-6]|pre|table)>/gi, "\n").replace(/<\/(td|th)>/gi, "	").replace(/<[^>]+>/g, "");
        const entities = {
          "&nbsp;": " ",
          "&lt;": "<",
          "&gt;": ">",
          "&amp;": "&",
          "&quot;": '"',
          "&#39;": "'",
          "&apos;": "'",
          "&times;": "\xD7",
          "&le;": "\u2264",
          "&ge;": "\u2265",
          "&hellip;": "\u2026"
        };
        s = s.replace(/&[a-zA-Z#0-9]+;/g, (m) => entities[m] !== void 0 ? entities[m] : /^&#\d+;$/.test(m) ? String.fromCodePoint(parseInt(m.slice(2, -1), 10)) : m);
        return s.replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").replace(/^\s+|\s+$/g, "");
      }
      function extractDivById(html, id) {
        const open = new RegExp(`<div[^>]*\\bid=['"]${id}['"][^>]*>`, "i");
        const m = open.exec(html);
        if (!m) return "";
        let i = m.index + m[0].length;
        let depth = 1;
        const tagRe = /<div\b[^>]*>|<\/div\s*>/gi;
        tagRe.lastIndex = i;
        let t;
        while (t = tagRe.exec(html)) {
          if (/^<\/div/i.test(t[0])) {
            depth--;
            if (depth === 0) return html.slice(i, t.index);
          } else {
            depth++;
          }
        }
        return html.slice(i);
      }
      function extractDivByClass(html, className) {
        const open = new RegExp(`<div[^>]*\\bclass=['"][^'"]*\\b${className}\\b[^'"]*['"][^>]*>`, "i");
        const m = open.exec(html);
        if (!m) return "";
        let i = m.index + m[0].length;
        let depth = 1;
        const tagRe = /<div\b[^>]*>|<\/div\s*>/gi;
        tagRe.lastIndex = i;
        let t;
        while (t = tagRe.exec(html)) {
          if (/^<\/div/i.test(t[0])) {
            depth--;
            if (depth === 0) return html.slice(i, t.index);
          } else depth++;
        }
        return html.slice(i);
      }
      async function fetchStatement(client, target, opts = {}) {
        const { inject = {} } = opts;
        const isPublic = target && target.scope === "public";
        const pid = target && typeof target === "object" ? target.pid : target;
        const url = isPublic ? `${client.base}${SITE.endpoints.problem}?id=${pid}` : `${client.base}${SITE.endpoints.problem}?cid=${client.cid}&pid=${pid}`;
        let html = "";
        if (typeof inject.statementFetcher === "function") {
          const r = await inject.statementFetcher({ url, cid: client.cid, pid, scope: isPublic ? "public" : "contest" });
          html = r && r.body ? r.body : r || "";
          if (!html) return { ok: false, text: "", html: "", source: url, reason: "\u6CE8\u5165\u7684\u9898\u9762\u6E90\u8FD4\u56DE\u7A7A" };
        } else {
          const r = await client.get(new URL(url).pathname + new URL(url).search, {
            Referer: isPublic ? `${client.base}${SITE.endpoints.problemset}` : `${client.base}${SITE.endpoints.contest}?cid=${client.cid}`,
            Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8"
          });
          if (r.status !== 200) {
            return { ok: false, text: "", html: "", source: url, reason: `\u9898\u9762\u9875 HTTP ${r.status}${r.error ? ` (${r.error})` : ""}` };
          }
          html = r.body;
        }
        const fullText = htmlToText(html);
        const lockedReason = (() => {
          if (/Not\s*Invited/i.test(html)) {
            return isPublic ? "Not Invited!\u2014\u2014\u8BE5\u9898\u672A\u5F00\u653E\u7ED9\u4F60" : "Not Invited!\u2014\u2014\u8FD9\u4E2A\u79C1\u6709\u4F5C\u4E1A\u6CA1\u628A\u4F60\u52A0\u8FDB\u540D\u5355\uFF08\u9700\u8001\u5E08\u628A\u8BE5\u8D26\u53F7\u52A0\u5165\u4F5C\u4E1A\uFF09\uFF0C\u6216\u8FD8\u6CA1\u7528\u5BC6\u7801\u89E3\u9501";
          }
          if (contestNeedsPassword(html)) return "\u8FD9\u4E2A\u4F5C\u4E1A\u9700\u8981\u5BC6\u7801\uFF1A\u586B\u5165\u4F5C\u4E1A\u5BC6\u7801\u540E\u4F1A\u81EA\u52A8\u89E3\u9501\uFF08\u754C\u9762 \u2460 \u91CC\u7684\u201C\u4F5C\u4E1A\u5BC6\u7801\u201D\uFF09";
          if (/比赛尚未开始或私有/.test(fullText)) return "\u6BD4\u8D5B\u5C1A\u672A\u5F00\u59CB\u6216\u79C1\u6709\uFF0C\u4E0D\u80FD\u67E5\u770B\u9898\u76EE";
          if (/不能查看题目/.test(fullText)) return "\u5F53\u524D\u8D26\u53F7\u4E0D\u80FD\u67E5\u770B\u8BE5\u9898";
          if (/Please\s*login|请登录/.test(fullText) && fullText.replace(/\s/g, "").length < 120) return "\u9700\u8981\u767B\u5F55\u540E\u624D\u80FD\u67E5\u770B\u9898\u9762";
          return "";
        })();
        const jumbo = extractDivByClass(html, "jumbotron");
        let body = "";
        let structure = "";
        if (jumbo) {
          let seg = jumbo;
          const h2s = [...seg.matchAll(/<h2[\s>]/gi)].map((m) => m.index);
          if (h2s.length >= 2) seg = seg.slice(h2s[1]);
          else if (h2s.length === 1) seg = seg.slice(h2s[0]);
          const tail = seg.search(/\[?\s*<a[^>]*>\s*提交|\[提交\]|\[状态\]/i);
          if (tail > 0) seg = seg.slice(0, tail);
          body = seg;
          structure = "bs3-jumbotron";
        } else {
          const inner = extractDivById(html, "problem-content");
          if (inner) {
            body = inner;
            structure = "problem-content";
          }
        }
        if (!body) {
          body = html;
          structure = "\u6574\u9875\u515C\u5E95";
        }
        const text = htmlToText(body);
        if (lockedReason) {
          return { ok: false, text: "", html, source: url, reason: lockedReason, structure, needsPassword: contestNeedsPassword(html) };
        }
        if (text.replace(/\s/g, "").length < 15) {
          return { ok: false, text: "", html, source: url, reason: `\u9898\u9762\u9875\u5185\u5BB9\u8FC7\u77ED\uFF08${text.replace(/\s/g, "").length} \u5B57\u7B26\uFF09\uFF0C\u53EF\u80FD\u672A\u53D6\u5230\u6B63\u6587`, structure };
        }
        return { ok: true, text, html, source: url, reason: "", structure, scoped: structure !== "\u6574\u9875\u515C\u5E95" };
      }
      function decodeHtmlEntities(s) {
        const named = {
          lt: "<",
          gt: ">",
          amp: "&",
          quot: '"',
          apos: "'",
          nbsp: " ",
          lsquo: "'",
          rsquo: "'",
          sbquo: "'",
          ldquo: '"',
          rdquo: '"',
          hellip: "\u2026",
          mdash: "\u2014",
          ndash: "\u2013",
          times: "\xD7",
          middot: "\xB7"
        };
        return String(s || "").replace(/&#x([0-9a-f]+);/gi, (_m, h) => String.fromCodePoint(parseInt(h, 16))).replace(/&#(\d+);/g, (_m, d) => String.fromCodePoint(Number(d))).replace(/&([a-z][a-z0-9]*);/gi, (m, n) => named[n.toLowerCase()] !== void 0 ? named[n.toLowerCase()] : m);
      }
      async function fetchCeInfo(client, sid) {
        if (!sid) return "";
        try {
          const r = await client.get(`${SITE.endpoints.ceInfo}${encodeURIComponent(sid)}`);
          if (r.status !== 200) return "";
          const html = String(r.body || "");
          const m = html.match(SITE.selectors.cePre) || html.match(SITE.selectors.ceFallback);
          if (!m) return "";
          return decodeHtmlEntities(m[1].replace(/<br\s*\/?>/gi, "\n").replace(/<[^>]+>/g, "")).replace(/\r/g, "").trim().slice(0, 4e3);
        } catch {
          return "";
        }
      }
      function extractHiddenFields(html) {
        const out = {};
        const re = /<input\b[^>]*>/gi;
        let m;
        while (m = re.exec(String(html || ""))) {
          const tag = m[0];
          if (!/\btype\s*=\s*['"]?hidden/i.test(tag)) continue;
          const name = (tag.match(/\bname\s*=\s*['"]([^'"]+)['"]/i) || [])[1];
          if (!name) continue;
          const value = (tag.match(/\bvalue\s*=\s*['"]([^'"]*)['"]/i) || [])[1] || "";
          out[name] = decodeHtmlEntities(value);
        }
        return out;
      }
      function pageErrorText(html, limit = 160) {
        const text = String(html || "").replace(/<script[\s\S]*?<\/script>/gi, " ").replace(/<style[\s\S]*?<\/style>/gi, " ").replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ").replace(/\s+/g, " ").trim();
        return text.slice(0, limit);
      }
      function extractTemplateFromHtml(html) {
        const raw = String(html || "");
        if (!raw) return "";
        const dec = (s) => String(s).replace(/<br\s*\/?>/gi, "\n").replace(/<[^>]+>/g, "").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#0*39;|&apos;/g, "'").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&");
        const blocks = [...raw.matchAll(/<pre[^>]*>([\s\S]*?)<\/pre>/gi)].map((m) => dec(m[1]));
        if (!blocks.length) return "";
        const scored = blocks.map((b) => {
          let sc = 0;
          if (/#\s*include/.test(b)) sc += 3;
          if (/\bint\s+main\s*\(/.test(b)) sc += 3;
          if (/\/\/\s*[A-Za-z][\w.-]*\d|pdsu-c\d/.test(b)) sc += 2;
          if (/[;{}]/.test(b)) sc += 1;
          return { b, sc };
        }).sort((x, y) => y.sc - x.sc);
        const best = scored[0];
        if (!best || best.sc < 4) return "";
        return best.b;
      }
      function parseContestList(html) {
        const out = [];
        for (const rowHtml of String(html).match(/<tr[\s\S]*?<\/tr>/gi) || []) {
          if (/<th[\s>]/i.test(rowHtml)) continue;
          const cidM = rowHtml.match(SITE.selectors.contestCid);
          if (!cidM) continue;
          const tds = rowHtml.match(/<td[\s\S]*?<\/td>/gi) || [];
          const text = (td) => td.replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ").replace(/\s+/g, " ").trim();
          const cells = tds.map(text);
          const statusText = cells[2] || "";
          let status = "other", remain = "";
          if (/运行中|进行中/.test(statusText)) {
            status = "running";
            const m = statusText.match(/剩余\s*([0-9]+天)?\s*([0-9]+小时)?\s*([0-9]+分)?\s*([0-9]+秒)?/);
            if (m) remain = [m[1], m[2], m[3], m[4]].filter(Boolean).join("");
          } else if (/已结束|结束/.test(statusText)) {
            status = "ended";
          } else if (/未开始|尚未开始|即将/.test(statusText)) {
            status = "pending";
          }
          out.push({
            cid: parseInt(cidM[1], 10),
            name: cells[1] || "",
            status,
            statusText,
            remain,
            private: /私有/.test(cells[3] || ""),
            privacy: cells[3] || "",
            creator: cells[4] || "",
            url: `${SITE.endpoints.contest}?cid=${cidM[1]}`
          });
        }
        return out;
      }
      function parseProblemList(html) {
        const out = [];
        for (const rowHtml of String(html).match(/<tr[\s\S]*?<\/tr>/gi) || []) {
          if (/<th[\s>]/i.test(rowHtml)) continue;
          const idM = rowHtml.match(SITE.selectors.problemPid);
          if (!idM) continue;
          const tds = rowHtml.match(/<td[\s\S]*?<\/td>/gi) || [];
          const text = (td) => td.replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ").replace(/\s+/g, " ").trim();
          const cells = tds.map(text);
          const nonEmpty = cells.filter((c) => c.length);
          out.push({
            id: parseInt(idM[1], 10),
            title: nonEmpty[1] || nonEmpty[0] || "",
            accepted: /√|Y|yes/i.test(nonEmpty[3] || "") ? true : /×|N|no/i.test(nonEmpty[3] || "") ? false : null,
            raw: nonEmpty
          });
        }
        return out;
      }
      async function fetchContests(client, { pages = 2 } = {}) {
        const all = [];
        const seen = /* @__PURE__ */ new Set();
        for (let p = 1; p <= pages; p++) {
          const r = await client.get(`${SITE.endpoints.contest}?page=${p}`, { Referer: `${client.base}/` });
          if (r.status !== 200) return { ok: false, error: `contest.php \u7B2C ${p} \u9875 HTTP ${r.status}`, contests: all };
          const list = parseContestList(r.body);
          if (!list.length) break;
          for (const c of list) if (!seen.has(c.cid)) {
            seen.add(c.cid);
            all.push(c);
          }
        }
        return { ok: true, contests: all };
      }
      async function fetchProblems(client, { pages = 1 } = {}) {
        const all = [];
        const seen = /* @__PURE__ */ new Set();
        for (let p = 1; p <= pages; p++) {
          const r = await client.get(`${SITE.endpoints.problemset}?page=${p}`, { Referer: `${client.base}/` });
          if (r.status !== 200) return { ok: false, error: `problemset.php \u7B2C ${p} \u9875 HTTP ${r.status}`, problems: all };
          const list = parseProblemList(r.body);
          if (!list.length) break;
          for (const x of list) if (!seen.has(x.id)) {
            seen.add(x.id);
            all.push(x);
          }
        }
        return { ok: true, problems: all };
      }
      var PROBLEM_DISABLED_RE = SITE.text.problemDisabled;
      function pidLabel(pid) {
        let n = pid, s = "";
        do {
          s = String.fromCharCode(65 + n % 26) + s;
          n = Math.floor(n / 26) - 1;
        } while (n >= 0);
        return s;
      }
      async function listContestProblems(client, { maxPid = 40, grace = 3, headGrace = 8 } = {}) {
        const out = [];
        let skipped = 0;
        let consecInvalid = 0;
        const missed = () => {
          skipped++;
          return ++consecInvalid > (out.length ? grace : headGrace);
        };
        for (let pid = 0; pid <= maxPid; pid++) {
          const r = await client.get(`${SITE.endpoints.problem}?cid=${client.cid}&pid=${pid}`, {
            Referer: `${client.base}${SITE.endpoints.contest}?cid=${client.cid}`,
            Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8"
          });
          if (r.status !== 200) {
            if (missed()) break;
            continue;
          }
          const html = r.body;
          if (/Not\s*Invited/i.test(html)) {
            return { ok: false, reason: "Not Invited!\u2014\u2014\u8FD9\u4E2A\u79C1\u6709\u4F5C\u4E1A\u8FD8\u6CA1\u628A\u4F60\u7684\u8D26\u53F7\u52A0\u8FDB\u540D\u5355\uFF0C\u6216\u6CA1\u7528\u5BC6\u7801\u89E3\u9501", problems: out, count: out.length };
          }
          if (contestNeedsPassword(html)) {
            return { ok: false, reason: "\u8FD9\u4E2A\u4F5C\u4E1A\u9700\u8981\u5BC6\u7801\uFF1A\u5728 \u2460 \u91CC\u586B\u597D\u4F5C\u4E1A\u5BC6\u7801\u540E\u70B9\u201C\u89E3\u9501\u201D\uFF0C\u518D\u70B9\u201C\u68C0\u67E5\u5168\u90E8\u9898\u6570\u201D", problems: out, count: out.length };
          }
          const fullText = htmlToText(html);
          if (/No Such Problem|没有该题目|题目不存在|题目不存在或已隐藏/i.test(fullText)) {
            if (missed()) break;
            continue;
          }
          if (PROBLEM_DISABLED_RE.test(fullText)) {
            if (missed()) break;
            continue;
          }
          let title = "";
          const h2 = html.match(/<h2[^>]*>([\s\S]*?)<\/h2>/i);
          if (h2) {
            title = htmlToText(h2[1]).replace(/^(?:问题|Problem)\s*[A-Z0-9]+\s*[:：]\s*/i, "").replace(/^#?\d+[:.、\s]+/, "").trim().slice(0, 60);
          }
          const jumbo = extractDivByClass(html, "jumbotron");
          const inner = extractDivById(html, "problem-content");
          const bodyHtml = jumbo || inner || html;
          const text = htmlToText(bodyHtml);
          if (text.replace(/\s/g, "").length < 15) {
            if (missed()) break;
            continue;
          }
          out.push({ pid, label: pidLabel(pid), title });
          consecInvalid = 0;
        }
        if (!out.length) {
          return {
            ok: false,
            count: 0,
            problems: [],
            reason: `\u4ECE pid=0 \u8D77\u8FDE\u7EED ${headGrace} \u4E2A\u4F4D\u7F6E\u90FD\u6CA1\u63A2\u5230\u9898\u9762\uFF1A\u786E\u8BA4 cid \u586B\u5BF9\u4E86\u3001\u4F5C\u4E1A\u5BC6\u7801\u5DF2\u300C\u89E3\u9501\u300D\uFF0C\u6216\u8FD9\u4E2A\u4F5C\u4E1A\u91CC\u786E\u5B9E\u8FD8\u6CA1\u6709\u9898`
          };
        }
        return { ok: true, problems: out, count: out.length };
      }
      var OjClient = class {
        constructor({ base, sid, cid, retry: retry2 = 2, timeoutMs = 2e4, inject = {}, cooldownMs = SITE.limits.cooldownMs }) {
          this.base = String(base || "").replace(/\/+$/, "");
          this.sid = sid;
          this.cid = cid;
          this.retry = retry2;
          this.timeoutMs = timeoutMs;
          this.inject = inject;
          this.cooldownMs = cooldownMs;
          this.gateKey = gate.gateKey(this.base, this.cid);
          this.site = SITE;
          this.cookie = `${SITE.auth.cookieName}=${sid}; lastlang=1`;
          this.rotated = false;
        }
        /**
         * ★ 服务端可能在任何响应里轮换 PHPSESSID —— 实测（2026-11-19）解锁作业的
         * POST contest.php?cid=N 会 session_regenerate_id，Set-Cookie 发新 id，
         * 解锁权限（c3241）记在**新会话**上。不接住的话，后续提交一律 "not invited"。
         * 所以每次响应都要看 set-cookie，换了就跟着更新 this.cookie，
         * 这样 submit() 里 makeAceKey(this.cookie) 才和请求头一致（WAF 校验的是请求 cookie）。
         */
        _absorbSession(r) {
          const raw = r && r.headers && (r.headers["set-cookie"] || r.headers["Set-Cookie"]);
          if (!raw) return false;
          const lines = Array.isArray(raw) ? raw : [String(raw)];
          for (const line of lines) {
            const m = String(line).match(/PHPSESSID=([^;\s]+)/);
            if (m && m[1] && m[1] !== this.sid) {
              this.sid = m[1];
              this.cookie = `PHPSESSID=${this.sid}; lastlang=1`;
              this.rotated = true;
              return true;
            }
          }
          return false;
        }
        async get(pathname, extra = {}) {
          const doReq = this.inject.request || request;
          const r = await doReq("GET", this.base + pathname, {
            headers: Object.assign({ Cookie: this.cookie }, extra),
            retry: this.retry,
            timeoutMs: this.timeoutMs
          });
          this._absorbSession(r);
          return r;
        }
        async post(pathname, body, extra = {}) {
          const doReq = this.inject.request || request;
          const r = await doReq("POST", this.base + pathname, {
            headers: Object.assign({ Cookie: this.cookie, Origin: this.base }, extra),
            body,
            retry: this.retry,
            timeoutMs: this.timeoutMs
          });
          this._absorbSession(r);
          return r;
        }
        status(userId, page, top) {
          const F = SITE.fields;
          const q = `${F.cid}=${this.cid}` + (userId ? `&${F.userId}=${encodeURIComponent(userId)}` : "") + (top ? `&${F.top}=${top}` : page > 1 ? `&${F.page}=${page}` : "");
          return this.get(`${SITE.endpoints.status}?${q}`, { Referer: `${this.base}${SITE.endpoints.contest}?cid=${this.cid}` });
        }
        async fetchStatusRows(userId, page, top) {
          const r = await this.status(userId, page, top);
          if (r.status !== 200) return { rows: [], http: r.status, error: r.error };
          return { rows: parseStatus(r.body), http: 200 };
        }
        async submit({ pid, source, language = 1, sourceEncoding = "raw", scope = "contest", fillMode = "auto" }) {
          const isPublic = scope === "public";
          const referer = isPublic ? `${this.base}${SITE.endpoints.submitPage}?id=${pid}` : `${this.base}${SITE.endpoints.submitPage}?cid=${this.cid}&pid=${pid}`;
          if (isPublic) {
            await this.get(SITE.endpoints.problemset, { Referer: `${this.base}/` });
          } else {
            await this.get(`${SITE.endpoints.contest}?cid=${this.cid}`, { Referer: `${this.base}/` });
          }
          const formPage = await this.get(new URL(referer).pathname + new URL(referer).search, {
            Referer: isPublic ? `${this.base}${SITE.endpoints.problemset}` : `${this.base}${SITE.endpoints.contest}?cid=${this.cid}`
          });
          const hidden = extractHiddenFields(formPage && formPage.body);
          const prepared = fillifySource(source, fillMode);
          const F = SITE.fields, D = SITE.defaults;
          const fields = isPublic ? [`${F.publicId}=${pid}`, `${F.lang}=${language}`] : [`${F.cid}=${this.cid}`, `${F.pid}=${pid}`, `${F.lang}=${language}`];
          fields.push(`${F.vcode}=` + encodeURIComponent(hidden[F.vcode] || D.vcode));
          fields.push(`${F.source}=${encodeURIComponent(encodeSource(prepared.source, sourceEncoding))}`);
          fields.push(`${F.inputText}=` + encodeURIComponent(D.inputText));
          fields.push(`${F.out}=` + encodeURIComponent(D.out));
          fields.push(`${F.csrf}=` + encodeURIComponent(hidden[F.csrf] || D.csrf));
          fields.push(`${F.aceKey}=${encodeURIComponent(makeAceKey(this.cookie))}`);
          const body = fields.join("&");
          const htmlHeaders = {
            Referer: referer,
            Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
            "Accept-Language": "zh-CN,zh;q=0.9",
            "Upgrade-Insecure-Requests": "1",
            "Sec-Fetch-Dest": "document",
            "Sec-Fetch-Mode": "navigate",
            "Sec-Fetch-Site": "same-origin"
          };
          const ajaxHeaders = {
            Referer: referer,
            Accept: "application/json, text/javascript, */*; q=0.01",
            "X-Requested-With": "XMLHttpRequest"
          };
          let r = await this._postGated(SITE.endpoints.submitAjax, body, ajaxHeaders);
          let accepted = r.status >= 300 && r.status < 400;
          let solutionId = "";
          let viaAjax = true;
          if (!accepted && r.status === 200) {
            const txt = String(r.body || "").trim();
            if (/^\d+$/.test(txt)) {
              accepted = true;
              solutionId = txt;
            } else {
              const r2 = await this._postGated(SITE.endpoints.submit, body, htmlHeaders);
              r = r2;
              viaAjax = false;
              accepted = r2.status >= 300 && r2.status < 400;
              if (!accepted && r2.status === 200) {
                const t2 = String(r2.body || "").trim();
                if (/^\d+$/.test(t2)) {
                  accepted = true;
                  solutionId = t2;
                }
              }
            }
          }
          this._lastOjPostAt = Date.now();
          const redirected = r.status >= 300 && r.status < 400;
          const error = accepted ? "" : r.error || pageErrorText(r.body) || (r.status === 500 ? "submit.php 500(\u672A\u767B\u5F55/\u88AB\u62D2)" : "");
          const loc = String(r.headers && (r.headers.location || r.headers.Location) || "");
          const um = loc.match(/[?&]user_id=([^&]+)/i);
          const submitUser = um ? decodeURIComponent(um[1]) : "";
          return Object.assign({}, r, {
            accepted,
            solutionId,
            viaAjax,
            submitUser,
            location: loc,
            error,
            fill: prepared,
            bodyPrepared: prepared.source,
            formFields: { csrf: !!hidden[F.csrf], vcode: !!hidden[F.vcode] }
          });
        }
        // ───────────── Test Run（OJ 自带「测试运行」：真编译真跑，不耗提交次数） ─────────────
        // 2026-11-19 实测（作业3358）：接口 = POST submit.php?ajax，题号取负（公共题 id=-N / 作业 cid=-cid）；
        // 判决轮询 status-ajax.php?solution_id=，完成码 13（Test Run 专用，非 AC 的 4）；
        // 真实输出/编译错误 = status-ajax.php?tr=1&solution_id=。
        // ★ source 口径：只传"空位内容"——服务端自动按标记把 source 拼进题目模板再编译。
        //   传"拼好的完整程序"反而错（整份被塞进一个空位 → 嵌套函数 CE）。
        //   所以这里与正式提交一样走 fillifySource 规范化：填空输出（标记分段）原样、完整程序原样。
        // Test Run 与正式提交共用 5 秒冷却（服务端口径）。
        // ★ 2026-12-02（B1）：冷却改由 lib/ojgate 的进程内 FIFO 闸门统一执行 ——
        //   多个异步调用方（流水线）同时走到 POST 时，"各自 sleep 到点再发"会撞车。
        //   这里保留旧方法只为兼容外部调用，内部提交路径不再使用。
        async _respectCooldown(ms = this.cooldownMs || 5200) {
          const now = Date.now();
          const wait = this._lastOjPostAt ? this._lastOjPostAt + ms - now : 0;
          if (wait > 0) await sleep(wait);
          this._lastOjPostAt = Date.now();
        }
        /**
         * 经闸门发 POST：串行化 + 冷却 + 429 全局暂停。
         * 429 时先暂停整条队列（Retry-After 优先，缺省 1.2s），再重试一次；
         * 仍失败就把 429 返回给调用方（由它决定记失败还是跳过）。
         */
        async _postGated(pathname, body, extra = {}) {
          const run = () => this.post(pathname, body, extra);
          let r = await gate.runThrough(this.gateKey, this.cooldownMs || 5200, run);
          if (r && r.status === 429) {
            const ra = parseInt(String(r.headers && r.headers["retry-after"] || ""), 10);
            gate.pauseGate(this.gateKey, Number.isFinite(ra) ? Math.min(1e4, ra * 1e3) : 1200);
            r = await gate.runThrough(this.gateKey, this.cooldownMs || 5200, run);
          }
          this._lastOjPostAt = Date.now();
          return r;
        }
        async testRun({ pid, source, language = 1, scope = "contest", fillMode = "auto", input = "", out = "" }) {
          if (!pid && pid !== 0) return { ok: false, solutionId: "", http: 0, error: "\u7F3A\u5C11\u9898\u53F7 pid", raw: "" };
          const isPublic = scope === "public";
          const referer = isPublic ? `${this.base}${SITE.endpoints.submitPage}?id=${pid}` : `${this.base}${SITE.endpoints.submitPage}?cid=${this.cid}&pid=${pid}`;
          if (isPublic) {
            await this.get(SITE.endpoints.problemset, { Referer: `${this.base}/` });
          } else {
            await this.get(`${SITE.endpoints.contest}?cid=${this.cid}`, { Referer: `${this.base}/` });
          }
          await this.get(new URL(referer).pathname + new URL(referer).search, {
            Referer: isPublic ? `${this.base}${SITE.endpoints.problemset}` : `${this.base}${SITE.endpoints.contest}?cid=${this.cid}`
          });
          const prepared = fillifySource(source, fillMode);
          const F = SITE.fields, D = SITE.defaults;
          const fields = isPublic ? [`${F.publicId}=${-pid}`, `${F.lang}=${language}`] : [`${F.cid}=${-this.cid}`, `${F.pid}=${pid}`, `${F.lang}=${language}`];
          fields.push(`${F.vcode}=` + encodeURIComponent(D.vcode));
          fields.push(`${F.source}=${encodeURIComponent(encodeSource(prepared.source, "raw"))}`);
          fields.push(`${F.inputText}=${encodeURIComponent(String(input || ""))}`);
          fields.push(`${F.out}=${encodeURIComponent(String(out || ""))}`);
          fields.push(`${F.csrf}=` + encodeURIComponent(D.csrf));
          fields.push(`${F.aceKey}=${encodeURIComponent(makeAceKey(this.cookie))}`);
          const r = await this._postGated(SITE.endpoints.submitAjax, fields.join("&"), {
            Referer: referer,
            Accept: "application/json, text/javascript, */*; q=0.01",
            "X-Requested-With": "XMLHttpRequest"
          });
          this._lastOjPostAt = Date.now();
          const body = String(r.body || "").trim();
          const m = body.match(/^\d+$/);
          const ok = r.status === 200 && !!m;
          let error = "";
          if (!ok) {
            if (r.status === 200) error = SITE.text.notInvited.test(body) ? "\u4F5C\u4E1A\u672A\u89E3\u9501\uFF08not invited\uFF09\uFF1A\u8BF7\u5728\u6D4F\u89C8\u5668\u91CC\u6253\u5F00\u8BE5\u4F5C\u4E1A\u5E76\u8F93\u5BC6\u7801\u89E3\u9501\u540E\u91CD\u8BD5" : body ? `\u54CD\u5E94\u5F02\u5E38\uFF1A${body.slice(0, 80)}` : "\u54CD\u5E94\u4E3A\u7A7A";
            else error = `HTTP ${r.status}${body ? " " + body.slice(0, 60) : ""}`;
          }
          return { ok, solutionId: m ? m[0] : "", http: r.status, error, raw: body };
        }
        // 轮询判决：完成（code >= 4，Test Run 完成码 13 / CE 11 也在此列）即返回
        // ★ 2026-12-02：固定 700ms×15 改成「快起慢收」退避（150ms 起、1s 封顶）：
        //   判题通常 1–3s 出结果，前几跳更快能让单题少等 1–3s；总上限与原来接近（约 11s）。
        async pollVerdict(solutionId, { tries = 14, gapMs = 150, maxGapMs = 1e3 } = {}) {
          let gap = gapMs;
          for (let i = 0; i < tries; i++) {
            await sleep(gap);
            gap = Math.min(maxGapMs, Math.max(gapMs, Math.round(gap * 1.6)));
            let r;
            try {
              r = await this.get(`${SITE.endpoints.statusAjax}${solutionId}`, { Referer: `${this.base}${SITE.endpoints.status}` });
            } catch (e) {
              continue;
            }
            if (r.status === 429) {
              await sleep(Math.min(3e3, gap * 2));
              continue;
            }
            if (r.status !== 200) continue;
            const code = parseInt(String(r.body).trim().split(",")[0], 10);
            if (Number.isFinite(code) && code >= 4) return { done: true, code, raw: String(r.body).trim() };
          }
          return { done: false, code: 0, raw: "" };
        }
        // 取 Test Run 结果：编译错误全文（CE）或程序真实 stdout
        async fetchRunOutput(solutionId) {
          const r = await this.get(`${SITE.endpoints.statusAjaxRun}${solutionId}`, { Referer: `${this.base}${SITE.endpoints.status}` });
          if (r.status !== 200) return { ok: false, text: "", http: r.status };
          return { ok: true, text: decodeHtmlEntities(String(r.body || "")), http: r.status };
        }
      };
      async function checkSession(client) {
        const r = await client.get(SITE.endpoints.submit, { Referer: `${client.base}/` });
        const isRedirect = r.status >= 300 && r.status < 400;
        const anon500 = r.status === 500 && !r.body.length;
        const ok = !anon500 && (isRedirect || r.status >= 200 && r.status < 300);
        return {
          ok,
          http: r.status,
          anon500,
          detail: anon500 ? "submit.php \u8FD4\u56DE 500(0 \u5B57\u8282) => PHPSESSID \u5DF2\u5931\u6548/\u672A\u767B\u5F55\u3002\u6D4F\u89C8\u5668\u91CD\u65B0\u767B\u5F55\u540E F12 \u2192 Application \u2192 Cookies \u590D\u5236\u65B0\u7684 PHPSESSID" : ok ? `\u6709\u6548\uFF08submit.php \u2192 HTTP ${r.status}\uFF09` : `submit.php \u8FD4\u56DE HTTP ${r.status}\uFF08\u975E 200/3xx\uFF0C\u4E14\u4E0D\u662F 500(0\u5B57\u8282)\uFF09\uFF0C\u4F1A\u8BDD\u72B6\u6001\u65E0\u6CD5\u5224\u5B9A`
        };
      }
      async function checkContest(client, cid) {
        const r = await client.get(`${SITE.endpoints.contest}?cid=${cid}`, { Referer: `${client.base}/` });
        if (r.status !== 200) {
          return { ok: false, detail: `contest.php \u8FD4\u56DE HTTP ${r.status}${r.error ? ` (${r.error})` : ""}` };
        }
        const html = r.body.replace(/<script[\s\S]*?<\/script>/gi, "");
        const needsPassword = contestNeedsPassword(r.body);
        const locked = /比赛尚未开始或私有|不能查看题目/.test(html);
        if (needsPassword) {
          return {
            ok: false,
            needsPassword: true,
            detail: "\u5F53\u524D\u9700\u8981\u4F5C\u4E1A\u5BC6\u7801\u624D\u80FD\u67E5\u770B\uFF08\u201C\u6BD4\u8D5B\u5C1A\u672A\u5F00\u59CB\u6216\u79C1\u6709\uFF0C\u4E0D\u80FD\u67E5\u770B\u9898\u76EE\u201D + \u5BC6\u7801\u8F93\u5165\u6846\uFF09"
          };
        }
        return {
          ok: !locked,
          needsPassword: false,
          detail: locked ? "\u5F53\u524D\u4E0D\u53EF\u8BBF\u95EE\uFF08\u201C\u6BD4\u8D5B\u5C1A\u672A\u5F00\u59CB\u6216\u79C1\u6709\uFF0C\u4E0D\u80FD\u67E5\u770B\u9898\u76EE\u201D\uFF09\u2014\u2014\u6BD4\u8D5B\u672A\u5F00\u59CB/\u5DF2\u7ED3\u675F/\u4E0D\u5728\u540D\u5355\u91CC\uFF0C\u63D0\u4EA4\u5FC5\u7136\u5931\u8D25" : "\u53EF\u8BBF\u95EE"
        };
      }
      function contestNeedsPassword(html) {
        const s = String(html || "");
        if (SITE.text.contestPassword.test(s)) return true;
        return SITE.text.contestPasswordHint.test(s) && SITE.text.contestForm.test(s);
      }
      async function unlockContest(client, cid, password) {
        if (!password) return { ok: false, needsPassword: true, error: "\u6CA1\u63D0\u4F9B\u5BC6\u7801" };
        const first = await client.get(`${SITE.endpoints.contest}?cid=${cid}`, { Referer: `${client.base}${SITE.endpoints.contest}` });
        if (first.status !== 200) {
          return { ok: false, error: `contest.php HTTP ${first.status}`, needsPassword: contestNeedsPassword(first.body) };
        }
        if (!contestNeedsPassword(first.body)) {
          return { ok: true, alreadyUnlocked: true };
        }
        const r = await client.post(`${SITE.endpoints.contest}?cid=${cid}`, `password=${encodeURIComponent(password)}`, {
          Referer: `${client.base}${SITE.endpoints.contest}?cid=${cid}`,
          Origin: client.base,
          Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8"
        });
        if (r.status >= 400) {
          return { ok: false, error: `\u63D0\u4EA4\u5BC6\u7801\u5931\u8D25 HTTP ${r.status}${r.error ? ` (${r.error})` : ""}`, needsPassword: true };
        }
        const check = await client.get(`${SITE.endpoints.contest}?cid=${cid}`, { Referer: `${client.base}${SITE.endpoints.contest}?cid=${cid}` });
        if (contestNeedsPassword(check.body)) {
          return { ok: false, needsPassword: true, error: "\u5BC6\u7801\u4E0D\u6B63\u786E\uFF08\u9875\u9762\u4ECD\u5728\u8981\u6C42\u8F93\u5165\u5BC6\u7801\uFF09" };
        }
        return { ok: true, http: r.status };
      }
      async function preflight({ base, sid, cid, retry: retry2 = 2, timeoutMs = 2e4, contestPassword = "", cooldownMs }) {
        const client = new OjClient({ base, sid, cid, retry: retry2, timeoutMs, cooldownMs });
        const [session, contest] = await Promise.all([
          checkSession(client),
          checkContest(client, cid)
        ]);
        const items = [
          { key: "session", label: "\u767B\u5F55\u4F1A\u8BDD", ok: session.ok, detail: session.detail, http: session.http }
        ];
        if (!contest.ok && contest.needsPassword) {
          if (!contestPassword) {
            items.push({
              key: "contest",
              label: `\u4F5C\u4E1A cid=${cid}`,
              ok: false,
              needsPassword: true,
              detail: '\u8FD9\u4E2A\u4F5C\u4E1A\u9700\u8981\u5BC6\u7801\uFF08\u4E0D\u662F"\u6CA1\u5F00\u59CB"\uFF09\u2014\u2014 \u586B\u5165\u4F5C\u4E1A\u5BC6\u7801\u540E\u4F1A\u81EA\u52A8\u89E3\u9501'
            });
          } else {
            const un = await unlockContest(client, cid, contestPassword);
            items.push({
              key: "contest",
              label: `\u4F5C\u4E1A cid=${cid}`,
              ok: un.ok,
              detail: un.ok ? un.alreadyUnlocked ? "\u53EF\u8BBF\u95EE\uFF08\u672C\u6765\u5C31\u4E0D\u9700\u8981\u5BC6\u7801\uFF09" : "\u5DF2\u7528\u5BC6\u7801\u89E3\u9501\u6210\u529F\uFF08\u4F1A\u8BDD\u5185\u6709\u6548\uFF09" : `\u5BC6\u7801\u89E3\u9501\u5931\u8D25\uFF1A${un.error}`
            });
          }
        } else {
          items.push({ key: "contest", label: `\u4F5C\u4E1A cid=${cid}`, ok: contest.ok, detail: contest.detail });
        }
        return { ok: items.every((i) => i.ok), items, client };
      }
      async function runBatch(cfg, onEvent = () => {
      }) {
        const {
          base,
          sid,
          cid,
          user = "",
          targets,
          language = 1,
          sourceEncoding = "raw",
          submitGap = 2500,
          pollInterval = 3e3,
          timeoutSec = 120,
          retry: retry2 = 2,
          timeoutMs = 2e4,
          obtainSource,
          dryRun = false,
          shouldStop = () => false,
          autoRetry = 2,
          promptExtra = "",
          languageName = "C++",
          contestPassword = "",
          cooldownMs,
          // 仅自测用：把 submit/testRun 的 5.2s 冷却调小
          fillMode = "auto",
          skipAc = true,
          maxVerifyRetry = 5,
          maxTokensPerProblem = 0,
          // 每题 LLM 输出 token 总预算；0=不设上限
          maxThinkingEscalations = 3
          // P2：整批最多几次"失败→升级思考"（0=不升级）
        } = cfg;
        const thinkingBudget = { used: 0, max: Math.max(0, Math.floor(Number(maxThinkingEscalations) || 0)) };
        const solveBudget = { maxVerifyRetry, maxTokensPerProblem, verify: cfg.verify, thinkingBudget };
        const gapMs = normalizeGapMs(submitGap);
        const emit = (type, data) => onEvent(Object.assign({ type, at: Date.now() }, data));
        const coreCheckFill = (src, mode) => {
          const info = checkFillSource(src);
          return Object.assign({}, info, { willWrap: mode !== "none" && !info.hasMarkers });
        };
        const pre = await preflight({ base, sid, cid, retry: retry2, timeoutMs, contestPassword, cooldownMs });
        emit("preflight", { items: pre.items, ok: pre.ok });
        if (!pre.ok) {
          emit("done", { fatal: true, reason: "\u9884\u68C0\u672A\u901A\u8FC7", items: pre.items });
          return { fatal: true, items: [], ac: 0, total: targets.length };
        }
        if (dryRun) {
          emit("done", { dryRun: true, total: targets.length, items: [] });
          return { dryRun: true, items: [], ac: 0, total: targets.length };
        }
        const client = pre.client;
        gate.resetGate(client.gateKey);
        const tBatch = Date.now();
        const perfAgg = { solveMs: 0, tokens: 0, proofCalls: 0, submitMs: 0, verdictMs: 0 };
        const submittedAt = /* @__PURE__ */ new Map();
        const verdictMsByLabel = /* @__PURE__ */ new Map();
        const submitIdByLabel = /* @__PURE__ */ new Map();
        const perfByLabel = /* @__PURE__ */ new Map();
        const absorbPerf = (meta, label) => {
          const p = meta && meta.perf;
          if (!p) return;
          perfAgg.solveMs += Number(p.totalMs) || 0;
          perfAgg.tokens += Number(p.tokens) || 0;
          perfAgg.proofCalls += Number(p.proofCalls) || 0;
          if (label) {
            if (!perfByLabel.has(label)) perfByLabel.set(label, []);
            perfByLabel.get(label).push(p);
          }
        };
        if (cfg.validateTargets !== false && targets.some((t) => t.scope !== "public")) {
          const tCheck = Date.now();
          let list = null;
          try {
            list = await listContestProblems(client);
          } catch (e) {
            list = { ok: false, reason: e && e.message || String(e) };
          }
          const targetsEv = {
            ok: !!(list && list.ok),
            count: list && list.count || 0,
            problems: list && list.problems || [],
            ms: Date.now() - tCheck
          };
          if (!targetsEv.ok) targetsEv.warn = list && list.reason || "\u65E0\u6CD5\u83B7\u53D6\u9898\u8868\uFF0C\u8DF3\u8FC7\u9898\u53F7\u6821\u9A8C";
          emit("targets", targetsEv);
          if (targetsEv.ok) {
            const have = new Set(targetsEv.problems.map((p) => p.pid));
            const bad = targets.filter((t) => t.scope !== "public" && !have.has(t.pid));
            if (bad.length) {
              const reason = `\u76EE\u6807\u9898\u53F7\u4E0D\u5728\u8BE5\u4F5C\u4E1A\u91CC\uFF1A${bad.map((t) => `${t.label}:${t.pid}`).join("\u3001")}\uFF08\u4F5C\u4E1A\u5B9E\u9645 ${targetsEv.count} \u9898\uFF1A${targetsEv.problems.map((p) => `${p.label}:${p.pid}`).join("\u3001")}\uFF09\u2014\u2014\u5DF2\u505C\u6B62\uFF0C\u672A\u63D0\u4EA4`;
              emit("done", { fatal: true, reason, items: [] });
              return { fatal: true, reason, items: [], ac: 0, total: targets.length };
            }
          }
        }
        const store = cfg.remember === false ? { pids: {} } : memory.loadVerdicts(base, cid);
        const histHashByLabel = /* @__PURE__ */ new Map();
        const histNormByLabel = /* @__PURE__ */ new Map();
        const histTurnsByLabel = /* @__PURE__ */ new Map();
        const ceByLabel = /* @__PURE__ */ new Map();
        const recFor = (t) => store.pids[String(t.pid)];
        const seedHistory = (t) => {
          if (!histTurnsByLabel.has(t.label)) {
            const rec = recFor(t);
            histTurnsByLabel.set(t.label, memory.historyMessages(rec));
            histHashByLabel.set(t.label, memory.seenHashes(rec));
            histNormByLabel.set(t.label, memory.seenNormHashes(rec));
            const n = (rec && rec.attempts || []).length;
            if (n) emit("memory", { target: t, phase: "loaded", attempts: n, lastVerdict: rec.lastVerdict || "" });
          }
          return histTurnsByLabel.get(t.label);
        };
        const baseline = await client.fetchStatusRows(user);
        const beforeIds = new Set(baseline.rows.map((r) => r.id));
        let maxSeenId = baseline.rows.length ? Math.max(...baseline.rows.map((r) => r.id)) : 0;
        emit("baseline", { count: baseline.rows.length, maxId: baseline.rows.length ? maxSeenId : null });
        let me = String(user || "").trim();
        let ownership = me ? "provided" : "unknown";
        const ownershipOk = () => ownership !== "unknown";
        let userProven = false;
        let identityMismatch = null;
        let warnedUnverifiedUser = false;
        let warnedUnattributed = false;
        let acPids = null;
        let whoamiDone = false;
        const learnAc = async () => {
          if (!me || acPids !== null) return;
          const pids = /* @__PURE__ */ new Set();
          const seen = /* @__PURE__ */ new Set();
          let top = null;
          let incomplete = "";
          try {
            for (let page = 1; page <= 20; page++) {
              let snap = null;
              for (let attempt = 0; attempt < 3; attempt++) {
                snap = await client.fetchStatusRows(me, 1, top);
                if (snap.http === 200) break;
                if (attempt < 2) await sleep(400 * (attempt + 1));
              }
              if (!snap || snap.http !== 200) {
                incomplete = `\u72B6\u6001\u9875 HTTP ${snap && snap.http || "?"}`;
                break;
              }
              const rows = snap.rows || [];
              if (!rows.length) break;
              if (rows.some((r) => r.user && r.user !== me)) {
                incomplete = "\u72B6\u6001\u9875 user_id \u8FC7\u6EE4\u5931\u6548";
                break;
              }
              let fresh = 0;
              let minId = Infinity;
              for (const r of rows) {
                if (seen.has(r.id)) continue;
                seen.add(r.id);
                fresh++;
                if (r.id < minId) minId = r.id;
                if (r.result === AC && r.pid !== null && r.pid !== void 0) pids.add(r.pid);
              }
              if (!fresh) break;
              if (rows.length < 20) break;
              top = minId - 1;
            }
          } catch (e) {
            incomplete = e.message;
          }
          if (incomplete) {
            acPids = /* @__PURE__ */ new Set();
            emit("skipac-unavailable", { reason: incomplete });
            return;
          }
          acPids = pids;
        };
        if (me) await learnAc();
        const learnWhoami = async (pid) => {
          if (me || whoamiDone) return;
          whoamiDone = true;
          try {
            for (let tries = 0; tries < 3 && !ownershipOk(); tries++) {
              const snap = await client.fetchStatusRows("");
              const cands = (snap.rows || []).filter((r) => !beforeIds.has(r.id) && r.pid === pid && r.user);
              for (const row of cands) {
                const verify = await client.fetchStatusRows(row.user, 1);
                if (verify.http !== 200) continue;
                const vrows = verify.rows || [];
                if (!vrows.length || vrows.some((r) => r.user && r.user !== row.user)) continue;
                const mine = vrows.find((r) => r.id === row.id);
                if (!mine) continue;
                me = row.user;
                ownership = "verified";
                emit("solve", { target: { label: "" }, phase: "whoami", user: me, verified: true });
                await learnAc();
                return;
              }
              if (tries < 2) await sleep(800);
            }
            emit("solve", { target: { label: "" }, phase: "whoami", error: "\u65E0\u6CD5\u786E\u8BA4\u672C\u4EBA\u8D26\u53F7\uFF08\u5019\u9009\u5747\u9A8C\u8BC1\u5931\u8D25\uFF09\uFF0C\u672C\u6B21\u4E0D\u542F\u7528\u5DF2AC\u8DF3\u8FC7" });
          } catch (e) {
          }
        };
        const sent = [];
        let blockedCount = 0;
        let stopped = false;
        let authLost = false;
        let warnedFormFields = false;
        const lastSource = /* @__PURE__ */ new Map();
        const sentSources = /* @__PURE__ */ new Map();
        const sentNorm = /* @__PURE__ */ new Map();
        const rememberSource = (label, src) => {
          lastSource.set(label, src);
          if (!sentSources.has(label)) sentSources.set(label, /* @__PURE__ */ new Set());
          sentSources.get(label).add(memory.hashSource(src));
          if (!sentNorm.has(label)) sentNorm.set(label, /* @__PURE__ */ new Set());
          sentNorm.get(label).add(hashNorm(src));
        };
        const isSeen = (label, src) => {
          const h = memory.hashSource(src);
          if ((sentSources.get(label) || /* @__PURE__ */ new Set()).has(h)) return true;
          if ((histHashByLabel.get(label) || /* @__PURE__ */ new Set()).has(h)) return true;
          const nh = hashNorm(src);
          if ((sentNorm.get(label) || /* @__PURE__ */ new Set()).has(nh)) return true;
          return (histNormByLabel.get(label) || /* @__PURE__ */ new Set()).has(nh);
        };
        for (let ti = 0; ti < targets.length; ti++) {
          const t = targets[ti];
          if (shouldStop()) {
            stopped = true;
            emit("stopped", { phase: "submit", at: t.label });
            break;
          }
          if (skipAc && t.scope !== "public" && acPids && userProven && acPids.has(t.pid)) {
            const item2 = Object.assign({}, t, {
              skippedAc: true,
              accepted: false,
              http: 0,
              verdict: "\u672A\u63D0\u4EA4\uFF1A\u6B64\u524D\u5DF2 AC\uFF0C\u6309\u300C\u5DF2 AC \u8DF3\u8FC7\u300D\u8BBE\u7F6E\u8DF3\u8FC7\uFF08\u8981\u5F3A\u5236\u91CD\u505A\u8BF7\u5173\u6389\u300C\u5DF2 AC \u8DF3\u8FC7\u300D\u52FE\u9009\uFF09",
              result: AC
            });
            sent.push(item2);
            emit("skipac", { target: t, pid: t.pid });
            continue;
          }
          let source = "";
          let meta = {};
          try {
            const got = await obtainSource(t, {
              client,
              emit,
              languageName,
              promptExtra,
              autoRetry,
              shouldStop,
              ...solveBudget,
              history: seedHistory(t),
              // 跨轮多轮：上一轮的失败源码放回上下文
              historyHint: memory.historyHint(recFor(t))
              // 跨轮摘要：以前交过几版、都判了什么
            });
            source = typeof got === "string" ? got : got && got.source || "";
            meta = got && got.meta || {};
            absorbPerf(meta, t.label);
            if (!source || !source.trim()) throw new Error("\u62FF\u5230\u7A7A\u6E90\u7801");
          } catch (e) {
            if (String(e && e.message || "").includes(STOP_SIGNAL)) {
              stopped = true;
              emit("stopped", { phase: "generate", at: t.label });
              break;
            }
            if (e.code === "verification-blocked" || String(e && e.message || "").includes(SAMPLE_FAIL_SIGNAL)) {
              blockedCount++;
              if (e.meta) absorbPerf(e.meta, t.label);
              const reason = e.blockReason || "\u6837\u4F8B\u81EA\u68C0\u591A\u8F6E\u4ECD\u4E0D\u7B26\uFF0C\u5DF2\u62E6\u4E0B\u672A\u63D0\u4EA4\uFF08\u4EA4\u4E0A\u53BB\u4E5F\u662F WA\uFF0C\u7559\u7740\u63D0\u4EA4\u6B21\u6570\uFF09";
              emit("solve", { target: t, phase: "blocked", reason, decision: e.decision || null });
              sent.push(Object.assign({}, t, {
                accepted: false,
                http: 0,
                blocked: true,
                blockReason: reason,
                verdict: `\u672A\u63D0\u4EA4\uFF1A${reason}`,
                error: reason
              }));
              continue;
            }
            const item2 = Object.assign({}, t, { accepted: false, error: `\u83B7\u53D6\u6E90\u7801\u5931\u8D25: ${e.message}` });
            sent.push(item2);
            emit("submit", { target: t, accepted: false, http: 0, error: item2.error });
            continue;
          }
          if (meta.genSource === "AI" && isSeen(t.label, source)) {
            emit("solve", { target: t, phase: "dupsame", crossRun: true, attempt: 0 });
            const rec = recFor(t);
            const lastAtt = (rec && rec.attempts || []).slice(-1)[0] || {};
            const ultimatum = retryFeedback(
              { verdict: rec ? rec.lastVerdict : "\u672A\u901A\u8FC7", time: lastAtt.time, memory: lastAtt.memory },
              lastAtt.ce || "",
              rec ? rec.lastSource : ""
            ) + "\n\u3010\u6700\u540E\u901A\u7252\u3011\u4F60\u521A\u624D\u7ED9\u51FA\u7684\u4EE3\u7801\u4E0E\u4E0A\u4E00\u8F6E\u8FD0\u884C\u4E2D\u5DF2\u5224\u5931\u8D25\u7684\u7248\u672C**\u76F8\u540C**\uFF08\u6216\u53EA\u6539\u4E86\u6CE8\u91CA/\u53D8\u91CF\u540D\uFF09\u3002\u8FD9\u6B21\u5FC5\u987B\u6539\u51FA\u5B9E\u8D28\u4E0D\u540C\uFF1A\u5148\u5199\u51FA\u4F60\u8BA4\u5B9A\u7684\u51FA\u9519\u539F\u56E0\uFF0C\u518D\u7ED9\u4FEE\u6B63\u540E\u7684\u4EE3\u7801\u3002\u7ED9\u4E0D\u51FA\u4E0D\u540C\u4EE3\u7801\u5C31\u4E0D\u8981\u8F93\u51FA\u3002";
            let got2 = null;
            try {
              got2 = await obtainSource(t, {
                client,
                emit,
                languageName,
                promptExtra,
                autoRetry,
                shouldStop,
                ...solveBudget,
                history: seedHistory(t).slice(-12),
                feedback: ultimatum
              });
            } catch (e) {
              if (String(e && e.message || "").includes(STOP_SIGNAL)) throw e;
            }
            const fixed = typeof got2 === "string" ? got2 : got2 && got2.source || "";
            if (fixed && fixed.trim() && !isSeen(t.label, fixed)) {
              source = fixed;
              meta = Object.assign({}, meta, got2 && got2.meta || {});
              absorbPerf(got2 && got2.meta, t.label);
            } else {
              const item2 = Object.assign({}, t, {
                accepted: false,
                http: 0,
                error: "\u4E0E\u6B64\u524D\u8FD0\u884C\u4E2D\u5DF2\u5224\u5931\u8D25\u7684\u7248\u672C\u76F8\u540C\uFF08\u6216\u4EC5\u6CE8\u91CA/\u53D8\u91CF\u540D\u4E0D\u540C\uFF09\uFF0C\u91CD\u95EE\u4E00\u6B21\u540E\u4ECD\u672A\u6539\u53D8\uFF0C\u5DF2\u8DF3\u8FC7\u63D0\u4EA4\uFF08\u4EA4\u4E86\u4E5F\u662F\u540C\u6837\u7684\u5224\u51B3\uFF09"
              });
              sent.push(item2);
              emit("submit", { target: t, accepted: false, http: 0, error: item2.error, source, meta });
              if (ti < targets.length - 1) await sleep(gapMs);
              continue;
            }
          }
          const effFillMode = meta.submitRaw ? "none" : fillMode;
          const pre2 = coreCheckFill(source, effFillMode);
          emit("fillcheck", { target: t, check: pre2 });
          if (!meta.submitRaw && pre2 && !pre2.ok) {
            const item2 = Object.assign({}, t, meta, {
              accepted: false,
              http: 0,
              error: `\u63D0\u4EA4\u4F53\u4E0D\u5408\u683C\uFF0C\u5DF2\u62E6\u4E0B\u672A\u63D0\u4EA4\uFF1A${pre2.problems.join("\uFF1B")}`
            });
            sent.push(item2);
            emit("submit", { target: t, accepted: false, http: 0, error: item2.error, source, meta });
            continue;
          }
          const tSubmit = Date.now();
          let r;
          try {
            submitIdByLabel.delete(t.label);
            r = await client.submit({ pid: t.pid, source, language, sourceEncoding, scope: t.scope || "contest", fillMode: effFillMode });
          } catch (e) {
            if (e && e.code === "auth-expired") {
              authLost = true;
              stopped = true;
              emit("auth-expired", { target: t, detail: e.message, via: "gate" });
              break;
            }
            throw e;
          }
          const submitMs = Date.now() - tSubmit;
          perfAgg.submitMs += submitMs;
          const accepted = typeof r.accepted === "boolean" ? r.accepted : r.status >= 300 && r.status < 400;
          const denied = !accepted && r.status === 500 && !String(r.body || "").length;
          const item = Object.assign({}, t, meta, {
            accepted,
            http: r.status,
            location: r.location,
            denied,
            submitMs,
            submitId: r.solutionId || null,
            error: r.error || (denied ? "submit.php 500(\u672A\u767B\u5F55/\u88AB\u62D2)" : ""),
            codeLenSent: source.length
          });
          sent.push(item);
          if (accepted) {
            rememberSource(t.label, source);
            if (r.solutionId) submitIdByLabel.set(t.label, String(r.solutionId));
            submittedAt.set(t.label, Date.now());
            if (!userProven) {
              if (r.submitUser) {
                if (me && r.submitUser !== me) {
                  identityMismatch = { configured: me, actual: r.submitUser };
                  stopped = true;
                  emit("user-mismatch", { target: t, configured: me, actual: r.submitUser });
                  break;
                }
                if (!me) me = r.submitUser;
                ownership = "verified";
                userProven = true;
                emit("whoami", { user: me, source: "submit-location", verified: true });
                await learnAc();
              } else if (!me) {
                await learnWhoami(t.pid);
                if (ownershipOk()) userProven = true;
              } else if (!warnedUnverifiedUser) {
                warnedUnverifiedUser = true;
                emit("user-unverified", { user: me, hint: "\u670D\u52A1\u7AEF 302 \u672A\u5E26 user_id\uFF0C\u65E0\u6CD5\u8BC1\u5B9E\u914D\u7F6E\u7684\u8D26\u53F7\uFF1B\u672C\u6B21\u4E0D\u542F\u7528\u300C\u5DF2 AC \u8DF3\u8FC7\u300D" });
              }
            }
          }
          emit("submit", {
            target: t,
            accepted,
            http: r.status,
            location: r.location,
            denied,
            error: item.error,
            source,
            meta,
            formFields: r.formFields || null,
            submitId: r.solutionId || null,
            viaAjax: r.viaAjax !== false
          });
          if (r.formFields && !r.formFields.csrf && !r.formFields.vcode && !warnedFormFields) {
            warnedFormFields = true;
            emit("formfields", {
              target: t,
              csrf: false,
              vcode: false,
              hint: "\u63D0\u4EA4\u9875\u6CA1\u6293\u5230\u9690\u85CF\u6821\u9A8C\u5B57\u6BB5\uFF08csrf/vcode\uFF09\uFF0C\u5DF2\u56DE\u843D\u9ED8\u8BA4\u503C\uFF1B\u82E5\u672C\u6279\u5168\u90E8\u63D0\u4EA4\u5931\u8D25\uFF0C\u5148\u68C0\u67E5\u7AD9\u70B9\u662F\u5426\u542F\u7528\u4E86\u6821\u9A8C\u7801"
            });
          }
          if (denied) {
            const sess = await checkSession(client);
            if (!sess.ok) {
              authLost = true;
              stopped = true;
              gate.markDead(client.gateKey, sess.detail);
              emit("auth-expired", { target: t, http: r.status, detail: sess.detail });
              break;
            }
          }
          if (ti < targets.length - 1) await sleep(gapMs);
        }
        if (authLost) {
          const reason = "\u4F1A\u8BDD\u5DF2\u5931\u6548\uFF08submit.php \u8FD4\u56DE 500/0 \u5B57\u8282\uFF09\uFF0C\u5DF2\u505C\u6B62\u672C\u6279\uFF1A\u8BF7\u91CD\u65B0\u767B\u5F55 OJ \u540E\u91CD\u8DD1";
          emit("done", { fatal: true, reason, items: sent, stopped: true, authLost: true });
          return { fatal: true, reason, items: sent, ac: 0, total: sent.length, stopped: true, authLost: true };
        }
        const effSent = sent.filter((s) => !s.skippedAc && !s.blocked);
        if (!sent.length || effSent.length && effSent.every((s) => !s.accepted)) {
          const firstErr = effSent.find((s) => s.error);
          let reason;
          if (firstErr) reason = `\u5168\u90E8\u672A\u80FD\u63D0\u4EA4\uFF1A${firstErr.error}`;
          else if (blockedCount > 0) {
            reason = `${blockedCount} \u9898\u5168\u90E8\u88AB\u672C\u5730\u6821\u9A8C\u62E6\u622A\uFF0C\u672A\u63D0\u4EA4\uFF08\u751F\u6210\u5185\u5BB9\u4E0D\u8FC7\u5173\uFF0C\u5982\u7F3A\u51FD\u6570\u5B9A\u4E49/\u683C\u5F0F\u4E0D\u7B26\uFF0C\u8BCA\u65AD\u89C1\u4E0A\u65B9\u65E5\u5FD7\uFF09`;
          } else reason = "\u5168\u90E8\u63D0\u4EA4\u88AB\u62D2\uFF08\u53EF\u80FD\u4F1A\u8BDD\u5931\u6548\u6216\u6BD4\u8D5B\u5DF2\u5173\u95ED\uFF09";
          emit("done", { fatal: true, reason, items: sent, stopped });
          return { fatal: true, reason, items: sent, ac: 0, total: sent.length, stopped };
        }
        const deadlineTotal = Date.now() + timeoutSec * 1e3 * Math.max(1, autoRetry + 1);
        const byLabel = /* @__PURE__ */ new Map();
        const attempts = /* @__PURE__ */ new Map();
        let round = 0;
        const pollOnce = async (batch, floorId) => {
          const deadline = Date.now() + timeoutSec * 1e3;
          let lastSig = "";
          let wait = Math.max(1, Math.min(pollInterval, Math.round(pollInterval / 3)));
          for (; ; ) {
            if (shouldStop()) {
              stopped = true;
              emit("stopped", { phase: "poll" });
              return;
            }
            if (!ownershipOk()) {
              if (!warnedUnattributed) {
                warnedUnattributed = true;
                emit("ownership-unknown", {
                  hint: "\u672A\u786E\u8BA4\u672C\u4EBA OJ \u8D26\u53F7\uFF0C\u672C\u6279\u5224\u51B3\u4E0D\u505A\u5F52\u5C5E\uFF08\u4E0D\u4F1A\u8BA4\u9886\u72B6\u6001\u9875\u4E0A\u522B\u4EBA\u7684\u884C\uFF09\uFF1B\u5EFA\u8BAE\u5728\u914D\u7F6E\u91CC\u586B\u5199\u7528\u6237\u540D\u540E\u91CD\u8DD1"
                });
              }
              return;
            }
            await sleep(wait);
            wait = Math.min(pollInterval, Math.max(1, Math.round(wait * 1.5)));
            round++;
            const snap = await client.fetchStatusRows(me);
            if (snap.http !== 200) emit("poll", { round, warn: `\u72B6\u6001\u9875\u8BF7\u6C42\u5931\u8D25 HTTP ${snap.http}` });
            maxSeenId = Math.max(maxSeenId, ...snap.rows.map((r) => r.id));
            const fresh = snap.rows.filter((r) => r.id > floorId && (!r.user || r.user === me));
            const acceptedInFlight = batch.filter((x) => x.accepted).length;
            for (const t of batch) {
              if (!t.accepted) continue;
              const wantId = submitIdByLabel.get(t.label);
              let row = wantId ? fresh.find((r) => String(r.id) === String(wantId)) : null;
              if (!row) {
                const mine = fresh.filter((r) => r.pid === t.pid);
                row = mine.length ? mine[0] : null;
              }
              if (!row && acceptedInFlight === 1) {
                const claimed = new Set([...byLabel.values()].map((r) => r.id));
                const cand = fresh.filter((r) => r.pid === null && !claimed.has(r.id));
                if (cand.length === 1) row = cand[0];
              }
              if (row) byLabel.set(t.label, row);
              if (row && row.isFinal && submittedAt.has(t.label) && !verdictMsByLabel.has(t.label)) {
                const ms = Date.now() - submittedAt.get(t.label);
                verdictMsByLabel.set(t.label, ms);
              }
            }
            const snapshot = batch.map((t) => {
              const row = byLabel.get(t.label);
              if (t.skippedAc) return { label: t.label, verdict: "\u672A\u63D0\u4EA4\uFF08\u6B64\u524D\u5DF2 AC\uFF0C\u8DF3\u8FC7\uFF09", result: AC, isFinal: true };
              if (!t.accepted) return { label: t.label, verdict: "\u63D0\u4EA4\u5931\u8D25", result: null, isFinal: true };
              if (!row) return { label: t.label, verdict: "\u6392\u961F\u4E2D", result: null, isFinal: false };
              return {
                label: t.label,
                verdict: row.verdict,
                result: row.result,
                isFinal: row.isFinal,
                memory: row.memory,
                time: row.time,
                id: row.id
              };
            });
            const sig = snapshot.map((s) => `${s.label}:${s.verdict}`).join("|");
            if (sig !== lastSig) {
              emit("poll", { round, snapshot });
              lastSig = sig;
            }
            const pending = batch.filter((t) => t.accepted && !t.skippedAc && (!byLabel.has(t.label) || !byLabel.get(t.label).isFinal));
            if (pending.length === 0) return;
            const hardStop = Date.now() >= deadline || Date.now() >= deadlineTotal;
            if (hardStop) {
              emit("poll", { round, timeout: true, pending: pending.map((t) => t.label) });
              return;
            }
          }
        };
        if (identityMismatch) {
          const reason = `\u767B\u5F55\u8D26\u53F7\u662F ${identityMismatch.actual}\uFF0C\u4F46\u914D\u7F6E\u7684 user \u662F ${identityMismatch.configured}\uFF1A\u5DF2\u505C\u6B62\u672C\u6279\u3002\u8BF7\u628A user \u6539\u6210 ${identityMismatch.actual}\uFF0C\u6216\u7559\u7A7A\u8BA9\u7A0B\u5E8F\u81EA\u52A8\u8BC6\u522B\u3002`;
          emit("done", { fatal: true, reason, items: sent, stopped: true, identityMismatch });
          return { fatal: true, reason, items: sent, ac: 0, total: sent.length, stopped: true, identityMismatch };
        }
        let current = sent;
        {
          const tPoll = Date.now();
          await pollOnce(current, maxSeenId);
          perfAgg.verdictMs += Date.now() - tPoll;
        }
        for (let attempt = 0; attempt < autoRetry; attempt++) {
          if (shouldStop()) {
            stopped = true;
            break;
          }
          const roundFloor = maxSeenId;
          const retryable = current.filter((t) => {
            if (!t.accepted || t.skippedAc) return false;
            const row = byLabel.get(t.label);
            return row && row.isFinal && row.result !== AC;
          });
          if (!retryable.length) break;
          const labels = retryable.map((t) => t.label);
          emit("retry", { attempt: attempt + 1, labels, verdicts: Object.fromEntries(labels.map((l) => [l, (byLabel.get(l) || {}).verdict])) });
          const batch = [];
          for (const t of retryable) {
            attempts.set(t.label, (attempts.get(t.label) || 1) + 1);
            const prev = byLabel.get(t.label);
            let ceDetail = "";
            if (prev && prev.id && /编译错误/.test(String(prev.verdict || ""))) {
              ceDetail = await fetchCeInfo(client, prev.id);
              if (ceDetail) ceByLabel.set(t.label, ceDetail);
              emit("cedetail", { target: t, sid: prev.id, ok: !!ceDetail, chars: ceDetail.length, detail: ceDetail });
            }
            try {
              const prevCode = lastSource.get(t.label) || "";
              const turns = histTurnsByLabel.get(t.label) || [];
              if (prevCode) {
                turns.push({ role: "assistant", content: prevCode });
                turns.push({
                  role: "user",
                  content: `\u5224\u51B3\u300C${prev ? prev.verdict : "\u672A\u901A\u8FC7"}\u300D${prev && prev.time ? `\uFF08\u8017\u65F6 ${prev.time}ms\uFF09` : ""}\uFF0C\u8FD9\u4E00\u7248\u672A\u901A\u8FC7\u3002`
                });
                histTurnsByLabel.set(t.label, turns);
              }
              const got = await obtainSource(t, {
                client,
                emit,
                languageName,
                promptExtra,
                autoRetry,
                shouldStop,
                ...solveBudget,
                attempt: attempt + 1,
                feedback: retryFeedback(prev, ceDetail, prevCode),
                history: turns.slice(-12)
              });
              let source = typeof got === "string" ? got : got && got.source || "";
              if (!source || !source.trim()) throw new Error("\u62FF\u5230\u7A7A\u6E90\u7801");
              if (isSeen(t.label, source)) {
                emit("solve", { target: t, phase: "dupsame", attempt: attempt + 1 });
                const got2 = await obtainSource(t, {
                  client,
                  emit,
                  languageName,
                  promptExtra,
                  autoRetry,
                  shouldStop,
                  ...solveBudget,
                  attempt: attempt + 1,
                  feedback: retryFeedback(prev, ceDetail, prevCode) + "\n\u3010\u6700\u540E\u901A\u7252\u3011\u4F60\u521A\u624D\u7ED9\u51FA\u7684\u4EE3\u7801\u4E0E\u4E0A\u4E00\u7248**\u76F8\u540C**\uFF08\u6216\u53EA\u6539\u4E86\u6CE8\u91CA/\u53D8\u91CF\u540D\uFF09\uFF08\u5224\u51B3\u300C" + String(prev ? prev.verdict : "\u672A\u901A\u8FC7") + "\u300D\uFF09\u3002\u8FD9\u6B21\u5FC5\u987B\u6539\u51FA\u5B9E\u8D28\u4E0D\u540C\uFF1A\u5148\u5199\u51FA\u4F60\u8BA4\u5B9A\u7684\u51FA\u9519\u884C\u53F7\u548C\u539F\u56E0\uFF0C\u518D\u7ED9\u4FEE\u6B63\u540E\u7684\u4EE3\u7801\u3002\u7ED9\u4E0D\u51FA\u4E0D\u540C\u4EE3\u7801\u5C31\u4E0D\u8981\u8F93\u51FA\u3002",
                  history: turns.slice(-12)
                });
                const s2 = typeof got2 === "string" ? got2 : got2 && got2.source || "";
                if (s2 && s2.trim()) source = s2;
              }
              if (isSeen(t.label, source)) {
                const item2 = Object.assign({}, t, {
                  accepted: false,
                  error: "\u91CD\u8BD5\u4E24\u6B21\u751F\u6210\u7684\u4EE3\u7801\u4E0E\u4E4B\u524D\u63D0\u4EA4\u8FC7\u7684\u7248\u672C\u76F8\u540C\uFF08\u6216\u4EC5\u6CE8\u91CA/\u53D8\u91CF\u540D\u4E0D\u540C\uFF09\uFF0C\u5DF2\u8DF3\u8FC7\u672C\u6B21\u63D0\u4EA4\uFF08\u4EA4\u4E86\u4E5F\u662F\u540C\u6837\u7684\u5224\u51B3\uFF09"
                });
                batch.push(item2);
                emit("submit", { target: t, accepted: false, http: 0, error: item2.error, retryOf: prev ? prev.id : null });
                continue;
              }
              const gotMeta = got && got.meta || {};
              absorbPerf(gotMeta, t.label);
              const effFillMode = gotMeta.submitRaw ? "none" : fillMode;
              const pre2 = coreCheckFill(source, effFillMode);
              emit("fillcheck", { target: t, check: pre2 });
              if (!gotMeta.submitRaw && pre2 && !pre2.ok) {
                throw new Error(`\u63D0\u4EA4\u4F53\u4E0D\u5408\u683C\uFF0C\u5DF2\u62E6\u4E0B\u672A\u63D0\u4EA4\uFF1A${pre2.problems.join("\uFF1B")}`);
              }
              const tSubmit = Date.now();
              submitIdByLabel.delete(t.label);
              const r = await client.submit({ pid: t.pid, source, language, sourceEncoding, scope: t.scope || "contest", fillMode: effFillMode });
              const submitMs = Date.now() - tSubmit;
              perfAgg.submitMs += submitMs;
              const accepted = typeof r.accepted === "boolean" ? r.accepted : r.status >= 300 && r.status < 400;
              const item = Object.assign({}, t, got && got.meta || {}, {
                accepted,
                http: r.status,
                location: r.location,
                submitMs,
                submitId: r.solutionId || null,
                error: r.error || "",
                codeLenSent: source.length
              });
              batch.push(item);
              if (accepted) {
                rememberSource(t.label, source);
                if (r.solutionId) submitIdByLabel.set(t.label, String(r.solutionId));
                submittedAt.set(t.label, Date.now());
                byLabel.delete(t.label);
              }
              emit("submit", {
                target: t,
                accepted,
                http: r.status,
                location: r.location,
                source,
                meta: item,
                retryOf: prev ? prev.id : null,
                submitId: r.solutionId || null,
                viaAjax: r.viaAjax !== false
              });
            } catch (e) {
              if (String(e && e.message || "").includes(STOP_SIGNAL)) {
                stopped = true;
                emit("stopped", { phase: "retry-generate", at: t.label });
                break;
              }
              if (e && e.code === "auth-expired") {
                authLost = true;
                stopped = true;
                emit("auth-expired", { target: t, detail: e.message, via: "gate" });
                break;
              }
              if (e && e.code === "verification-blocked") {
                blockedCount++;
                if (e.meta) absorbPerf(e.meta, t.label);
                const reason = e.blockReason || "\u6837\u4F8B\u81EA\u68C0\u591A\u8F6E\u4ECD\u4E0D\u7B26\uFF0C\u5DF2\u62E6\u4E0B\u672A\u63D0\u4EA4";
                emit("solve", { target: t, phase: "blocked", reason, decision: e.decision || null });
                batch.push(Object.assign({}, t, {
                  accepted: false,
                  http: 0,
                  blocked: true,
                  blockReason: reason,
                  verdict: `\u672A\u63D0\u4EA4\uFF1A${reason}`,
                  error: reason
                }));
                continue;
              }
              const item = Object.assign({}, t, { accepted: false, error: `\u91CD\u8BD5\u83B7\u53D6\u6E90\u7801\u5931\u8D25: ${e.message}` });
              batch.push(item);
              emit("submit", { target: t, accepted: false, http: 0, error: item.error, retryOf: prev ? prev.id : null });
            }
            await sleep(gapMs);
          }
          for (const t of batch) {
            const idx = current.findIndex((c) => c.label === t.label);
            if (idx >= 0) current[idx] = t;
            else current.push(t);
          }
          {
            const tPoll = Date.now();
            await pollOnce(batch, roundFloor);
            perfAgg.verdictMs += Date.now() - tPoll;
          }
        }
        if (authLost) {
          const reason = "\u4F1A\u8BDD\u5DF2\u5931\u6548\uFF08submit.php \u8FD4\u56DE 500/0 \u5B57\u8282\uFF09\uFF0C\u5DF2\u505C\u6B62\u672C\u6279\uFF1A\u8BF7\u91CD\u65B0\u767B\u5F55 OJ \u540E\u91CD\u8DD1";
          emit("done", { fatal: true, reason, items: current, stopped: true, authLost: true });
          return { fatal: true, reason, items: current, ac: 0, total: current.length, stopped: true, authLost: true };
        }
        const items = current.map((t) => {
          const row = byLabel.get(t.label);
          const unattributed2 = !!(t.accepted && !t.skippedAc && !ownershipOk());
          const item = Object.assign({}, t, {
            unattributed: unattributed2,
            verdict: t.skippedAc ? "\u672A\u63D0\u4EA4\uFF1A\u6B64\u524D\u5DF2 AC\uFF0C\u6309\u300C\u5DF2 AC \u8DF3\u8FC7\u300D\u8BBE\u7F6E\u8DF3\u8FC7" : t.blocked ? `\u672A\u63D0\u4EA4\uFF1A${t.blockReason || "\u88AB\u672C\u5730\u6821\u9A8C\u62E6\u4E0B"}` : !t.accepted ? "\u63D0\u4EA4\u5931\u8D25" : row ? row.verdict : unattributed2 ? "\u5DF2\u63D0\u4EA4\uFF08\u8D26\u53F7\u672A\u786E\u8BA4\uFF0C\u5224\u51B3\u672A\u5F52\u5C5E\uFF09" : "\u672A\u51FA\u7ED3\u679C",
            result: t.skippedAc ? AC : row ? row.result : null,
            memory: row ? row.memory : "",
            time: row ? row.time : "",
            codeLen: row ? row.len : "",
            // submitId 保留提交时服务端返回的 sid；statusId/id 是状态页最终归属到的那一行
            submitId: t.submitId || null,
            statusId: row ? row.id : null,
            id: row ? row.id : null,
            // 兼容旧 UI：工作台结果表的"提交ID"列读 it.id
            submitMs: t.submitMs || 0,
            // E1：本次提交的 HTTP 耗时
            verdictMs: verdictMsByLabel.get(t.label) || 0,
            // E1：提交成功 → 终判的等待
            attempts: attempts.get(t.label) || 1
          });
          if (cfg.remember !== false && t.accepted && !t.skippedAc && ownershipOk()) {
            try {
              memory.recordVerdict(base, cid, {
                pid: t.pid,
                label: t.label,
                verdict: item.verdict,
                source: lastSource.get(t.label) || "",
                time: row ? row.time : "",
                memory: row ? row.memory : "",
                submitId: row ? row.id : null,
                ceDetail: ceByLabel.get(t.label) || "",
                ac: row ? row.result === AC : false
              });
            } catch (e) {
              emit("memory", { target: t, phase: "record-failed", error: e.message });
            }
          }
          return item;
        });
        const ac = items.filter((i) => i.result === AC && !i.skippedAc).length;
        const skippedAc = items.filter((i) => i.skippedAc).length;
        const unattributed = items.filter((i) => i.unattributed).length;
        const blockedShown = items.filter((i) => i.blocked).length;
        const out = {
          fatal: false,
          items,
          ac,
          skippedAc,
          unattributed,
          blocked: blockedShown,
          total: items.length,
          stopped,
          // E1：整批性能账本（solve 阶段来自 solveWithLlm，submit/verdict 在本层计时）
          perf: Object.assign({ totalMs: Date.now() - tBatch }, perfAgg)
        };
        try {
          const explicitPath = typeof cfg.perfLog === "string" && cfg.perfLog ? cfg.perfLog : "";
          const envOff = String(typeof process !== "undefined" && process.env && process.env.OJ_PERF_LOG || "") === "0";
          const enabled = cfg.perfLog !== false && (!!explicitPath || !envOff);
          if (enabled && typeof __dirname !== "undefined" && nodeFs && typeof nodeFs.writeFileSync === "function") {
            const inAsar = /app\.asar/i.test(String(__dirname));
            const home = typeof process !== "undefined" && process.env && (process.env.APPDATA || process.env.USERPROFILE || process.env.HOME) || "";
            const baseDir = inAsar && home ? `${home}/oj-batch/perf` : `${__dirname}/../logs/perf`;
            const file = explicitPath || `${baseDir}/perf-cid${cid}-${(/* @__PURE__ */ new Date()).toISOString().replace(/[:.]/g, "-")}.json`;
            const cut = Math.max(file.lastIndexOf("/"), file.lastIndexOf("\\"));
            if (cut > 0) nodeFs.mkdirSync(file.slice(0, cut), { recursive: true });
            const rec = perfLog.buildRecord({ base, cid, out, items, perfByLabel });
            nodeFs.writeFileSync(file, JSON.stringify(rec, null, 1), "utf8");
            emit("perf-log", { file });
          }
        } catch (e) {
        }
        emit("done", out);
        return out;
      }
      var STOP_SIGNAL = "__STOPPED_BY_USER__";
      var SAMPLE_FAIL_SIGNAL = "__SAMPLE_CHECK_FAILED__";
      function blockedError(decision, maxRounds) {
        const r = decision && decision.reason || {};
        const head = String(r.diagnosis || "\u9A8C\u8BC1\u672A\u901A\u8FC7").split("\n")[0];
        const noProof = r.kind === "no-proof" || r.id === "\u672A\u9A8C\u8BC1";
        const em = r.emit || {};
        const one = (s) => String(s == null ? "" : s).replace(/\s*\n+\s*/g, "\u23CE").trim().slice(0, 80);
        const diff = em.got != null && em.want != null ? `\uFF08\u5B9E\u9645\u8F93\u51FA\u300C${one(em.got)}\u300D\u2260 \u671F\u671B\u300C${one(em.want)}\u300D\uFF09` : "";
        const detail = noProof ? "\u672A\u9A8C\u8BC1\uFF08\u771F\u7F16\u8BD1\u4E0D\u53EF\u7528\uFF0C\u4E25\u683C\u6A21\u5F0F\u5DF2\u62E6\u4E0B\uFF09" : `${r.id || "\u9A8C\u8BC1"} ${maxRounds > 0 ? `\u6821\u9A8C ${maxRounds} \u8F6E\u4ECD\u672A\u901A\u8FC7` : "\u6821\u9A8C\u672A\u901A\u8FC7"}\uFF1A${head}${diff}`;
        const e = new Error(SAMPLE_FAIL_SIGNAL + " " + detail);
        e.code = "verification-blocked";
        e.decision = decision;
        e.blockReason = `${detail}\uFF0C\u5DF2\u62E6\u4E0B\u672A\u63D0\u4EA4`;
        return e;
      }
      async function solveWithLlm(target, ctx = {}) {
        const {
          client,
          llmClient,
          emit = () => {
          },
          languageName = "C++",
          promptExtra = "",
          attempt = 1,
          feedback = "",
          systemPrompt = DEFAULT_SYSTEM,
          statementMode = "fetch",
          manualStatement = "",
          onDelta = null,
          contestPassword = "",
          maxStatementChars = 2e4,
          shouldStop = () => false,
          // 提交前样例试跑：默认开。没有编译器时这是唯一能挡住"答案错误"的手段。
          selfCheck = true,
          // ★ 通用验证闭环：提交前最多重做 maxVerifyRetry 次（maxSampleRound 为旧名兼容）。
          //   maxTokensPerProblem：本题 LLM 累计输出 token 上限，0=不限（防止反复重做空转烧额度）。
          maxVerifyRetry,
          maxSampleRound,
          maxTokensPerProblem = 0,
          // 多轮记忆：history = 此前轮次 [{role,content}]（跨轮落盘 + 本轮重试累积），
          // historyHint = 跨轮历史摘要（拼进提示词）。都没有就是以前的单轮行为。
          history = [],
          historyHint = ""
        } = ctx;
        if (!llmClient || !llmClient.baseUrl || !llmClient.model) {
          throw new Error("\u5927\u6A21\u578B\u672A\u914D\u7F6E\uFF1A\u8BF7\u5728\u754C\u9762\u586B base_url \u4E0E\u6A21\u578B\u540D");
        }
        const tBegin = Date.now();
        if (shouldStop()) {
          emit("stopped", { phase: "generate", at: target.label });
          throw new Error(STOP_SIGNAL);
        }
        let statement = "";
        let statementSource = "";
        let statementHtml = "";
        let unlocked = "";
        if (statementMode === "manual" && manualStatement) {
          statement = manualStatement;
          statementSource = "\u624B\u52A8\u63D0\u4F9B";
        } else if (statementMode !== "skip") {
          emit("statement", { target, phase: "fetch" });
          let st = await fetchStatement(client, target);
          if (!st.ok && contestPassword && client && target.scope !== "public") {
            const un = await unlockContest(client, client.cid, contestPassword);
            emit("statement", { target, phase: "unlock", ok: un.ok, error: un.error || "" });
            if (un.ok) {
              unlocked = un.alreadyUnlocked ? "\u672C\u6765\u65E0\u9700\u5BC6\u7801" : "\u5DF2\u7528\u5BC6\u7801\u89E3\u9501";
              st = await fetchStatement(client, target);
            }
          }
          statement = st.text;
          statementHtml = st.html || "";
          statementSource = st.ok ? st.source : `\u53D6\u9898\u9762\u5931\u8D25\uFF1A${st.reason}`;
          emit("statement", { target, ok: st.ok, source: st.source, reason: st.reason, chars: statement.length, structure: st.structure });
        } else {
          statementSource = "\u5DF2\u8DF3\u8FC7\u9898\u9762\uFF08\u76F2\u5199\uFF09";
        }
        if (statement.length > maxStatementChars) statement = statement.slice(0, maxStatementChars);
        const tStatement = Date.now();
        if (statementMode === "fetch" && !String(statement || "").trim()) {
          const reason = statementSource || "\u9898\u9762\u4E3A\u7A7A";
          emit("solve", { target, phase: "nostatement", error: reason });
          throw new Error(`\u9898\u9762\u672A\u53D6\u5230\uFF08${reason}\uFF09\uFF0C\u5DF2\u505C\u6B62\u751F\u6210\uFF0C\u907F\u514D\u4EA4\u7A7A\u58F3\u4EE3\u7801\u3002\u53EF\u7528 --skip-statement \u663E\u5F0F\u76F2\u5199\u3002`);
        }
        const tplFromHtml = extractTemplateFromHtml(statementHtml);
        const tplForCheck = tplFromHtml || statement;
        if (shouldStop()) {
          emit("stopped", { phase: "generate", at: target.label });
          throw new Error(STOP_SIGNAL);
        }
        const fmt = await analyzeSubmissionFormat(statement, { llmClient, template: tplFromHtml });
        if (fmt.mode === "unresolved") {
          emit("solve", { target, phase: "format-unresolved", via: fmt.via, reason: fmt.reason });
          throw new Error(`\u63D0\u4EA4\u683C\u5F0F\u8BFB\u4E0D\u5230\uFF08${fmt.reason}\uFF09\uFF0C\u5DF2\u8DF3\u8FC7\u672C\u9898\u3001\u672A\u63D0\u4EA4`);
        }
        const submitMode = fmt.mode;
        const isFill = submitMode === "fill";
        const isFunction = submitMode === "function";
        const fillProto = fmt.protocol || null;
        if (isFill && !(fillProto && fillProto.blanks > 0)) {
          emit("solve", { target, phase: "format-unresolved", reason: "\u586B\u7A7A\u9898\u6CA1\u6709\u53EF\u7528\u7684\u6807\u8BB0\u534F\u8BAE" });
          throw new Error("\u586B\u7A7A\u9898\u6CA1\u6709\u53EF\u7528\u7684\u6807\u8BB0\u534F\u8BAE\uFF0C\u5DF2\u8DF3\u8FC7\u672C\u9898\u3001\u672A\u63D0\u4EA4");
        }
        emit("solve", {
          target,
          phase: "format",
          mode: submitMode,
          via: fmt.via,
          reason: fmt.reason,
          blanks: fmt.blanks || 0,
          marker: fillProto && fillProto.token || ""
        });
        const perf = { statementMs: tStatement - tBegin, formatMs: Date.now() - tStatement, generateMs: 0, verifyMs: 0 };
        const sysPrompt = isFill ? FILL_SYSTEM : isFunction ? FUNCTION_SYSTEM : systemPrompt;
        const extraAll = [promptExtra, historyHint, feedback].filter(Boolean).join("\n");
        const user = isFill ? buildFillUserPrompt({
          statement,
          label: target.label,
          pid: target.pid,
          cid: client ? client.cid : "",
          base: client ? client.base : "",
          language: languageName,
          template: tplForCheck,
          extra: extraAll
        }) : isFunction ? buildFunctionUserPrompt({
          statement,
          label: target.label,
          pid: target.pid,
          cid: client ? client.cid : "",
          base: client ? client.base : "",
          language: languageName,
          extra: extraAll
        }) : buildUserPrompt({
          statement,
          label: target.label,
          pid: target.pid,
          cid: client ? client.cid : "",
          base: client ? client.base : "",
          language: languageName,
          extra: extraAll
        });
        emit("solve", { target, phase: "start", statementChars: statement.length, attempt, fill: isFill, mode: submitMode });
        const t0 = Date.now();
        let res;
        let source = "";
        let fillParts = null;
        let unverifiedSubmit = false;
        let askUser = user;
        const explicitVerify = maxVerifyRetry !== void 0 && maxVerifyRetry !== null && maxVerifyRetry !== "" ? Number(maxVerifyRetry) : maxSampleRound !== void 0 && maxSampleRound !== null && maxSampleRound !== "" ? Number(maxSampleRound) : 5;
        const maxVerify = Number.isFinite(explicitVerify) ? Math.max(0, Math.floor(explicitVerify)) : 5;
        const numTokens = (r) => {
          const u = r && r.usage || {};
          return Number(u.completion_tokens != null ? u.completion_tokens : u.total_tokens || 0) || 0;
        };
        const turns = Array.isArray(history) ? history.slice() : [];
        let boostTokens = 0;
        let activeLlm = llmClient;
        let thinkingEscalated = false;
        const thinkingCapable = () => /deepseek|bigmodel|glm/i.test(`${activeLlm.model || ""} ${activeLlm.baseUrl || ""}`);
        const escalateThinking = () => {
          if (thinkingEscalated || !thinkingCapable()) return false;
          const tb = ctx.thinkingBudget;
          if (tb) {
            if (tb.used >= tb.max) return false;
            tb.used++;
          }
          const clone = Object.assign(Object.create(Object.getPrototypeOf(activeLlm)), activeLlm);
          clone.thinking = true;
          clone.maxTokens = Math.max(Number(clone.maxTokens) || 0, 16384);
          activeLlm = clone;
          thinkingEscalated = true;
          emit("solve", { target, phase: "thinking-escalated", model: clone.model, used: tb ? tb.used : null, max: tb ? tb.max : null });
          return true;
        };
        const askOnce = async () => {
          const call = { system: sysPrompt, user: askUser, history: turns };
          if (boostTokens) call.maxTokens = boostTokens;
          if (onDelta) {
            try {
              return await activeLlm.chatStream(call, onDelta);
            } catch (e) {
              emit("solve", { target, phase: "fallback", error: e.message });
              return await activeLlm.chat(call);
            }
          }
          return await activeLlm.chat(call);
        };
        const verifyCfg = ctx.verify && typeof ctx.verify === "object" ? ctx.verify : {};
        const policy = createArbiterPolicy(verifyCfg);
        let proofCalls = 0;
        const VALIDATORS = buildValidators({ isFill, isFunction, braceDeltaOf });
        const ojPort = selfCheck && client ? createOjPort(client, { target, emit, onProof: () => {
          proofCalls++;
        } }) : null;
        const sample = extractSamples(statement);
        const budget = createBudget({
          maxRounds: maxVerify,
          maxTokens: maxTokensPerProblem,
          maxGuessAdvice: policy.maxGuessAdvice
        });
        while (true) {
          if (shouldStop()) {
            emit("stopped", { phase: "generate", at: target.label });
            throw new Error(STOP_SIGNAL);
          }
          const tGen = Date.now();
          res = await askOnce();
          perf.generateMs += Date.now() - tGen;
          if (res.empty || !String(res.text || res.code || "").trim()) {
            const fin = res.finishReason || "";
            const usage = res.usage || {};
            const used = usage.completion_tokens != null ? `\uFF08\u8F93\u51FA ${usage.completion_tokens} tokens\uFF09` : "";
            emit("solve", {
              target,
              phase: "empty",
              finishReason: fin,
              usage,
              viaReasoning: !!res.viaReasoning,
              reason: `\u6A21\u578B\u8FD4\u56DE\u4E86\u7A7A\u5185\u5BB9\uFF0Cfinish_reason=${fin || "\u672A\u77E5"}${used}`
            });
            if (fin === "length" && !boostTokens && llmClient.maxTokens) {
              boostTokens = Math.min(llmClient.maxTokens * 2, 65536);
              emit("solve", { target, phase: "empty-boost", maxTokens: boostTokens });
              continue;
            }
            throw new Error(`\u6A21\u578B\u8FD4\u56DE\u7A7A\u5185\u5BB9\uFF08finish_reason=${fin || "\u672A\u77E5"}${used}\uFF09\uFF0C\u5DF2\u62E6\u4E0B\u672A\u63D0\u4EA4\u3002` + (fin === "length" ? "\u8F93\u51FA\u957F\u5EA6\u4E0A\u9650\u88AB\u8017\u5C3D\u3002\u82E5\u7528 DeepSeek\uFF0C\u63D2\u4EF6\u5DF2\u81EA\u52A8\u5173\u95ED\u601D\u8003\u6A21\u5F0F\uFF1B\u4ECD\u5931\u8D25\u8BF7\u786E\u8BA4\u6A21\u578B\u540D\u6B63\u786E\u3001API Key \u989D\u5EA6\u5145\u8DB3\u3002" : "\u8BF7\u786E\u8BA4\u6A21\u578B\u540D\u53EF\u7528\u3001API Key \u989D\u5EA6\u5145\u8DB3\u3002"));
          }
          turns.push({ role: "assistant", content: String(res.text || res.code || "") });
          budget.chargeTokens(numTokens(res));
          let parsed = null, built = null, parts = null, candSource = "";
          if (!isFill) {
            if (isFunction) {
              candSource = String(extractCode(res.text || res.code || "") || res.code || "").trim();
              if (/^\s*#\s*include\b/m.test(candSource)) {
                candSource = candSource.split(/\r?\n/).filter((l) => !/^\s*#\s*include\b/.test(l) && !/^\s*using\s+namespace\s+std\s*;/.test(l)).join("\n").trim();
              }
            } else {
              candSource = (res.code || "").trim();
            }
          } else {
            parsed = parseFillAnswer(res.text || res.code, fmt.blanks || fillProto.blanks || 1, tplForCheck);
            if (parsed.ok && parsed.parts.size) {
              built = buildFillSubmission(parsed.parts, fillProto, tplForCheck);
              parts = parsed.parts;
              candSource = built.source;
              if (built.keptDefinitions && built.keptDefinitions.length) {
                emit("solve", { target, phase: "keepdef", kept: built.keptDefinitions });
              }
              if (built.dropped.length || countStatementBlanks(statement) > 0 && parsed.parts.size !== countStatementBlanks(statement)) {
                emit("solve", {
                  target,
                  phase: "fillwarn",
                  got: parsed.parts.size,
                  real: countStatementBlanks(statement),
                  dropped: built.dropped,
                  chars: candSource.length,
                  preview: candSource.slice(0, 300)
                });
              }
            }
          }
          const fullCode = isFill ? composeFullProgram(tplForCheck, parts, fillProto) || candSource : candSource;
          const cctx = {
            source: candSource,
            parts,
            parsed,
            built,
            fullCode,
            tplForCheck,
            fillProto,
            statement,
            shouldStop,
            res,
            isFill,
            isFunction,
            scope: target.scope || "contest"
          };
          const tVerify = Date.now();
          const collected = await collect(cctx, VALIDATORS, { port: ojPort, sample, policy });
          perf.verifyMs += Date.now() - tVerify;
          const decision = arbitrate(collected, budget, policy);
          if (decision.action !== "submit" && ctx.escalateThinking !== false) escalateThinking();
          if (decision.action !== "submit" && collected.proof && collected.proof.outcome === "pass") {
            const strictVals = (collected.facts || []).filter((f) => f.outcome === "fail").map((f) => f.id);
            if (strictVals.length) emit("solve", { target, phase: "validator-contradiction", validators: strictVals, strict: true });
          }
          if (decision.action === "submit") {
            if (decision.contradiction && decision.contradiction.length) {
              emit("solve", { target, phase: "validator-contradiction", validators: decision.contradiction });
            }
            if (decision.overruled && decision.overruled.length) {
              emit("solve", {
                target,
                phase: "validator-overruled",
                validators: decision.overruled,
                unverified: !!decision.unverified
              });
            }
            if (decision.unverified) {
              unverifiedSubmit = true;
              emit("solve", { target, phase: "verify-unverified", oracle: decision.oracle });
            }
            source = candSource;
            fillParts = parts;
            break;
          }
          const failure = toLegacyFailure(decision.reason);
          const roundNo = budget.used.rounds;
          const head = (failure.diagnosis || "").split("\n")[0];
          if (decision.action === "abort") {
            emit("solve", { target, phase: failure.failPhase, rounds: roundNo + 1, diagnosis: head });
            const e = blockedError(decision, budget.maxRounds);
            e.meta = {
              perf: Object.assign({}, perf, {
                rounds: budget.used.rounds + 1,
                tokens: budget.used.tokens,
                proofCalls,
                totalMs: Date.now() - tBegin
              })
            };
            throw e;
          }
          emit("solve", {
            target,
            phase: "verify",
            validator: failure.validator,
            round: roundNo,
            max: budget.maxRounds,
            diagnosis: head
          });
          emit("solve", Object.assign({
            target,
            round: roundNo,
            max: budget.maxRounds
          }, failure.emit || {}, { phase: failure.phase }));
          if (budget.tokensExceeded()) {
            emit("solve", { target, phase: "token-limit", used: budget.used.tokens, limit: budget.maxTokens });
            const e = new Error(SAMPLE_FAIL_SIGNAL + ` \u672C\u9898\u7D2F\u8BA1\u8F93\u51FA ${budget.used.tokens} tokens \u5DF2\u8FBE\u4E0A\u9650 ${budget.maxTokens}\uFF0C\u907F\u514D\u7A7A\u8F6C\u70E7\u989D\u5EA6`);
            e.code = "verification-blocked";
            e.blockReason = `\u672C\u9898\u7D2F\u8BA1\u8F93\u51FA ${budget.used.tokens} tokens \u5DF2\u8FBE\u4E0A\u9650 ${budget.maxTokens}\uFF0C\u5DF2\u62E6\u4E0B\u672A\u63D0\u4EA4\uFF08\u907F\u514D\u7A7A\u8F6C\u70E7\u989D\u5EA6\uFF09\u3002`;
            throw e;
          }
          turns.push({
            role: "user",
            content: [
              "===== \u81EA\u52A8\u6821\u9A8C\u672A\u901A\u8FC7\uFF08\u8FD9\u6837\u4EA4\u4E0A\u53BB\u5FC5\u9519\uFF0C\u5DF2\u62E6\u4E0B\u672A\u63D0\u4EA4\uFF09=====",
              `\u68C0\u67E5\u9879\uFF1A${failure.validator}`,
              failure.diagnosis
            ].join("\n")
          });
          askUser = [
            user,
            "",
            "\u4E0A\u9762\u662F\u5BF9\u4F60\u4E0A\u4E00\u7248\u8F93\u51FA\u7684\u81EA\u52A8\u6821\u9A8C\u8BCA\u65AD\uFF0C\u8BF7\u9010\u6761\u4FEE\u6B63\u540E\u91CD\u65B0\u8F93\u51FA\u5168\u90E8\u5185\u5BB9\u3002",
            "\u586B\u7A7A\u9898\u4ECD\u7528\u6210\u5BF9\u6807\u8BB0\u5305\u4F4F\u6BCF\u4E2A\u7A7A\u4F4D\uFF0C\u4E0D\u8981\u628A\u6A21\u677F\u539F\u6709\u7684 #include / main \u6284\u56DE\u6765\u3002"
          ].join("\n");
        }
        const llmMs = Date.now() - t0;
        if (!source) throw new Error("\u5927\u6A21\u578B\u6CA1\u6709\u8FD4\u56DE\u53EF\u7528\u4EE3\u7801\uFF08\u56DE\u7B54\u4E3A\u7A7A\uFF09");
        const perfSummary = Object.assign({}, perf, {
          rounds: budget.used.rounds + 1,
          tokens: budget.used.tokens,
          proofCalls,
          totalMs: Date.now() - tBegin
        });
        emit("solve", {
          target,
          phase: "done",
          attempt,
          llmMs,
          fill: isFill,
          fillBlanks: fillParts ? fillParts.size : 0,
          mode: submitMode,
          codeChars: source.length,
          usage: res.usage || null,
          finishReason: res.finishReason || null,
          preview: source.slice(0, 200),
          perf: perfSummary,
          source
          // 完整代码随事件带出（悬浮窗「查看代码」用；postMessage/内存通道量级可承受）
        });
        return {
          source,
          meta: {
            statementSource,
            statementChars: statement.length,
            unlocked,
            isFill,
            fillBlanks: fillParts ? fillParts.size : 0,
            submitMode,
            submitRaw: !isFill,
            // 非填空（full/function）不包标记，原样提交
            model: llmClient.model,
            llmMs,
            usage: res.usage || null,
            finishReason: res.finishReason || null,
            attempts: attempt,
            genSource: "AI",
            unverified: unverifiedSubmit,
            // 无真编译结论就提交（fail-open）
            perf: perfSummary
            // E1：runBatch 汇总用
          }
        };
      }
      module.exports = {
        UA,
        VERDICT,
        FINAL_RESULTS,
        AC,
        DEFAULT_SYSTEM,
        sleep,
        normalizeGapMs,
        parseIntervalMs,
        formatInterval,
        verdictOf,
        isFinal,
        htmlToText,
        extractDivById,
        extractDivByClass,
        request,
        makeAceKey,
        encodeSource,
        checkFillSource,
        fillifySource,
        parseStatus,
        OjClient,
        checkSession,
        checkContest,
        contestNeedsPassword,
        unlockContest,
        preflight,
        runBatch,
        fetchStatement,
        solveWithLlm,
        extractTemplateFromHtml,
        retryFeedback,
        fetchCeInfo,
        decodeHtmlEntities,
        extractHiddenFields,
        pageErrorText,
        parseContestList,
        parseProblemList,
        fetchContests,
        fetchProblems,
        listContestProblems
      };
    }
  });

  // lib/providers.js
  var require_providers = __commonJS({
    "lib/providers.js"(exports, module) {
      "use strict";
      init_buffer_global();
      init_process_global();
      var LLM_PROVIDERS = {
        deepseek: {
          label: "DeepSeek\uFF08\u63A8\u8350\xB7\u6700\u4FBF\u5B9C\uFF09",
          baseUrl: "https://api.deepseek.com",
          model: "deepseek-flash",
          docs: "https://platform.deepseek.com/api_keys",
          docsLabel: "\u53BB DeepSeek \u7533\u8BF7 Key",
          tip: "\u56FD\u5185\u76F4\u8FDE\u3001\u4EF7\u683C\u6700\u4F4E\uFF08\u5145 10 \u5143\u80FD\u7528\u5F88\u4E45\uFF09\u3002\u6CE8\u518C\u540E\u70B9\u300CAPI Keys\u300D\u521B\u5EFA\uFF0C\u590D\u5236 sk- \u5F00\u5934\u7684\u5BC6\u94A5\u7C98\u8D34\u5230\u4E0B\u9762\u3002\u672C\u5DE5\u5177\u5DF2\u81EA\u52A8\u5173\u95ED\u601D\u8003\u6A21\u5F0F\uFF0C\u65E0\u9700\u4F60\u8BBE\u7F6E\u3002"
        },
        glm: {
          label: "\u667A\u8C31 GLM\uFF08\u6709\u514D\u8D39\u989D\u5EA6\uFF09",
          baseUrl: "https://open.bigmodel.cn/api/paas/v4",
          model: "glm-4.6",
          docs: "https://bigmodel.cn/usercenter/proj-mgmt/apikeys",
          docsLabel: "\u53BB\u667A\u8C31\u7533\u8BF7 Key",
          tip: "\u667A\u8C31\u5F00\u653E\u5E73\u53F0\uFF0C\u6CE8\u518C\u9001\u514D\u8D39\u989D\u5EA6\u3002\u767B\u5F55\u540E\u70B9\u300CAPI Keys\u300D\u521B\u5EFA\uFF0C\u590D\u5236 API Key \u7C98\u8D34\u5230\u4E0B\u9762\u3002glm-4.6 \u652F\u6301\u4E0A\u65B9\u7684\u601D\u8003\u6A21\u5F0F\u5F00\u5173\uFF08\u5F00=\u6DF1\u5EA6\u63A8\u7406\u66F4\u51C6\uFF0C\u5173=\u66F4\u5FEB\u66F4\u7701\uFF09\u3002"
        },
        qwen: {
          label: "\u901A\u4E49\u5343\u95EE\uFF08\u963F\u91CC\u4E91\uFF09",
          baseUrl: "https://dashscope.aliyuncs.com/compatible-mode/v1",
          model: "qwen-plus",
          docs: "https://help.aliyun.com/zh/model-studio/get-api-key",
          docsLabel: "\u53BB\u963F\u91CC\u4E91\u7533\u8BF7 Key",
          tip: "\u963F\u91CC\u4E91\u767E\u70BC\u5E73\u53F0\uFF0C\u65B0\u7528\u6237\u6709\u514D\u8D39\u989D\u5EA6\u3002\u7528\u300COpenAI \u517C\u5BB9\u6A21\u5F0F\u300D\u7684\u5730\u5740\uFF0C\u672C\u5DE5\u5177\u5DF2\u81EA\u52A8\u586B\u597D\u3002"
        },
        kimi: {
          label: "Kimi\uFF08\u6708\u4E4B\u6697\u9762\uFF09",
          baseUrl: "https://api.moonshot.cn/v1",
          model: "moonshot-v1-8k",
          docs: "https://platform.moonshot.cn/console/api-keys",
          docsLabel: "\u53BB Kimi \u7533\u8BF7 Key",
          tip: "Moonshot \u5F00\u653E\u5E73\u53F0\uFF0C\u6CE8\u518C\u9001\u989D\u5EA6\u3002\u590D\u5236 API Key \u7C98\u8D34\u5230\u4E0B\u9762\u3002"
        },
        openai: {
          label: "OpenAI\uFF08\u56FD\u5916\xB7\u9700\u5916\u5E01\u5361\uFF09",
          baseUrl: "https://api.openai.com/v1",
          model: "gpt-4o-mini",
          docs: "https://platform.openai.com/api-keys",
          docsLabel: "\u53BB OpenAI \u7533\u8BF7 Key",
          tip: "\u9700\u56FD\u5916\u8D26\u53F7\u4E0E\u5916\u5E01\u652F\u4ED8\uFF0C\u56FD\u5185\u7F51\u7EDC\u53EF\u80FD\u65E0\u6CD5\u76F4\u8FDE\u3002\u65B0\u624B\u5EFA\u8BAE\u7528 DeepSeek\u3002"
        },
        custom: {
          label: "\u81EA\u5B9A\u4E49\uFF08\u5176\u4ED6\u517C\u5BB9\u670D\u52A1 / \u7F51\u5173\uFF09",
          baseUrl: "",
          model: "",
          docs: "",
          docsLabel: "",
          tip: "\u9009\u8FD9\u4E2A\u540E\uFF0C\u8BF7\u5728\u4E0B\u65B9\u300C\u9AD8\u7EA7\u8BBE\u7F6E\u300D\u91CC\u81EA\u5DF1\u586B\u63A5\u53E3\u5730\u5740\u548C\u6A21\u578B\u540D\u3002\u4EFB\u4F55\u517C\u5BB9 /v1/chat/completions \u7684\u670D\u52A1\u90FD\u80FD\u7528\u3002"
        }
      };
      var DEFAULT_PROVIDER = "deepseek";
      function getProvider(id) {
        return LLM_PROVIDERS[id] || LLM_PROVIDERS[DEFAULT_PROVIDER];
      }
      function matchProvider(baseUrl, model) {
        const base = String(baseUrl || "").toLowerCase().trim();
        const mdl = String(model || "").toLowerCase().trim();
        if (/deepseek\.com/.test(base)) return "deepseek";
        if (/bigmodel\.cn/.test(base)) return "glm";
        if (/dashscope|aliyuncs/.test(base)) return "qwen";
        if (/moonshot\.cn/.test(base)) return "kimi";
        if (/api\.openai\.com/.test(base)) return "openai";
        if (base) return "custom";
        if (/^deepseek(-|$)/.test(mdl)) return "deepseek";
        if (/^glm-/.test(mdl)) return "glm";
        if (/^qwen/.test(mdl)) return "qwen";
        if (/^moonshot/.test(mdl)) return "kimi";
        if (/^gpt-/.test(mdl)) return "openai";
        return "custom";
      }
      function upgradeModelName(providerId, model) {
        const m = String(model || "").trim();
        if (providerId === "deepseek" && (m === "deepseek-chat" || m === "deepseek-reasoner" || m === "deepseek-v4-flash")) {
          return LLM_PROVIDERS.deepseek.model;
        }
        return m;
      }
      module.exports = { LLM_PROVIDERS, DEFAULT_PROVIDER, getProvider, matchProvider, upgradeModelName };
    }
  });

  // extension/src/entry.js
  init_buffer_global();
  init_process_global();
  var ojcore = require_ojcore();
  var llm = require_llm();
  var retry = require_retry();
  var providers = require_providers();
  var OJCore = Object.assign({}, ojcore, llm, retry, providers);
  globalThis.OJCore = OJCore;
  if (typeof window !== "undefined") window.OJCore = OJCore;
})();
