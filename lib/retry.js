'use strict';
/**
 * lib/retry.js —— 重试反馈与去重辅助（从 ojcore.js 抽出，便于单测与瘦身）。
 * 纯函数，无副作用，可被 runBatch / solveWithLlm 共用。
 */

/**
 * 构造「上一轮失败后，喂给模型的下一次提示词」。
 * @param {object} prev   上一轮提交记录（含 verdict）
 * @param {string} detail OJ 回给我们的判定原文（CE 是带行号编译器输出；其余可为空）
 * @param {string} prevCode 上一版提交的源码（贴给模型，让它「对着错的改」而非凭记忆重写）
 */
function retryFeedback(prev, detail, prevCode) {
  if (!prev) return '';
  const v = String(prev.verdict || '未通过');
  const head = `上一次提交判决为「${v}」。请重新审题后修正。`;
  // 站点能给的真实实测数据（以前只进结果表、不喂模型 —— TLE 连"卡在多少毫秒"都不知道）
  const measured = [];
  if (prev.time != null && prev.time !== '' && prev.time !== 0) measured.push(`运行耗时 ${prev.time}ms`);
  if (prev.memory != null && prev.memory !== '' && prev.memory !== 0) measured.push(`占用内存 ${prev.memory}KB`);
  let dataLine = '';
  if (measured.length) {
    dataLine = `\n【本次实测】${measured.join('，')}。`;
    if (/时间超限/.test(v)) {
      dataLine += '程序确实在跑（不是死在那不动），是**复杂度**超出时限：要换更优算法或剪枝/记忆化，微调常数没用。\n';
    } else if (/运行错误/.test(v)) {
      dataLine += '是中途崩溃，不是输出错：优先查数组越界、空指针、除零。\n';
    } else if (/答案错误|格式错误/.test(v)) {
      dataLine += '程序完整跑完没有崩溃，错的是**输出内容/逻辑**本身，与崩溃无关。\n';
    }
  }
  // OJ 回给我们的原文（CE 是带行号的编译器输出）—— 比任何"通用清单"都直接
  const raw = String(detail || '').trim();
  const proof = raw
    ? `\n【OJ 判定原文（带行号，逐条对应到你写的代码上，别整段重写无关部分）】\n\`\`\`\n${raw}\n\`\`\`\n`
    : '';
  // 把上一版原文贴给它，让它"对着错的改"，而不是凭记忆再写一遍。
  const codePart = String(prevCode || '').trim()
    ? `\n【你上一版提交的代码 —— 判决「${v}」】\n\`\`\`\n${String(prevCode).trim()}\n\`\`\`\n`
      + '要求：先逐行读懂上面这份代码，明确指出是哪一行/哪几行导致了这次判决，然后只修正错误之处。\n'
      + '如果你发现自己又要写出和上一版几乎一样的代码，说明你正在重复同一个错误，'
      + '停下来回到题面（尤其看模板里每个函数在调用处收到的实参是什么角色），换正确的写法。\n'
      + '绝对不要原样重发 —— 同样的代码再交一遍只会得到同样的判决。\n'
    : '';
  if (/编译错误/.test(v)) {
    return head + dataLine + proof + codePart + '\n这次是编译错误，按顺序排查：\n'
      + '① 模板里（尤其 main 里）调用了、但整份模板都没定义的函数 —— 这种空位要写**完整的函数定义**'
      + '（返回类型 + 函数名 + 参数表 + 大括号），只写函数体语句会报"未声明的标识符"；\n'
      + '② 反过来，模板里已经有签名的空位只写语句，绝不能再写函数头（会函数套函数/重复定义）；\n'
      + '③ 变量与函数是否都在使用前声明过、分号与花括号是否配对、有没有用到模板里根本不存在的名字。';
  }
  if (/时间超限/.test(v)) {
    return head + dataLine + proof + codePart + '\n这次是时间超限，按顺序排查：\n'
      + '① 循环是否真会结束 —— 用负数当下标/哨兵最容易一路下推成死循环；\n'
      + '② 递归是否收敛、有没有重复计算（必要时记忆化）；\n'
      + '③ 复杂度是否超过题面数据范围（该 O(n) 的写成了 O(n^2)）。';
  }
  if (/运行错误/.test(v)) {
    return head + dataLine + proof + codePart + '\n这次是运行错误，重点查：数组越界、空栈/空指针、除零、读到未初始化的变量。';
  }
  if (/答案错误|格式错误|输出超限/.test(v)) {
    return head + dataLine + proof + codePart + '\n这次是答案/格式不对，重点核对四件事：\n'
      + '① 样例：把你的代码按题面"样例输入"跑一遍，输出要和"样例输出"逐字符一致（顺序/大小写/分隔符/换行）；\n'
      + '② 下标/指针的移动方向与顺序：先取值还是先移指针、指针朝大下标还是小下标走，'
      + '写反一个就会整体错位或读到从没写过的空位（循环队列、栈、链表这类题高发）；\n'
      + '③ 调用关系：若模板里有多个函数，看它们在调用处各传了什么（谁被搜索、谁被修改），别把主串/模式串写反；\n'
      + '④ 别只看样例：题面输入描述里的每条约束（正负数、多位数、多组数据、结束标记）都要照顾到。';
  }
  return head + dataLine + proof + codePart;
}

/** 去空白后是否相同（用于重试去重：生成的新代码与上一版一样就别再交） */
function sameCode(a, b) {
  return String(a || '').replace(/\s+/g, '') === String(b || '').replace(/\s+/g, '');
}

module.exports = { retryFeedback, sameCode };
