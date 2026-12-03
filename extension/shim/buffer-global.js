// esbuild inject: 把代码里未定义的 Buffer 绑定到纯 JS Buffer 实现
import { Buffer as B } from 'buffer';
export const Buffer = B;
