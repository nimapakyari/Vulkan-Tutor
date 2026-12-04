export const arrayChapterCopy = {
  en: {
    title: "Arrays and operation costs",
    goal: "Use array indexes, trace a linear search, and explain how many moves an array edit needs.",
    objective: "Read, search and edit arrays while tracing the comparisons, moves and copies that determine cost.",
  },
  fa: {
    title: "آرایه و هزینهٔ عملیات",
    goal: "با اندیس آرایه کار کن، جست‌وجوی خطی را قدم‌به‌قدم دنبال کن و تعداد جابه‌جایی‌های یک ویرایش را توضیح بده.",
    objective: "آرایه را بخوان، در آن جست‌وجو کن و آن را ویرایش کن. در هر اجرا، مقایسه‌ها، جابه‌جایی‌ها و کپی‌ها را بشمار.",
  },
};

export const arrayLessonCopy = {
  "zero-index": {
    skill: "array.index.zero-based",
    en: {
      title: "Zero-based indexes",
      objective: "Locate an array cell by its zero-based index.",
      model: "An index labels the position of a cell. In an array with zero-based indexes, the first cell is index 0. In `[8, 3, 5]`, the value 8 sits at index 0 and the third cell, which holds 5, sits at index 2.",
      bridge: "Read the position label before choosing the cell.",
    },
    fa: {
      title: "اندیس از صفر",
      objective: "خانهٔ آرایه را با اندیسِ شروع‌شونده از صفر پیدا کن.",
      model: "اندیس شمارهٔ جایگاه یک خانه است. در این آرایه شماره‌گذاری از صفر شروع می‌شود. در آرایهٔ `[8, 3, 5]`، مقدار ۸ در خانهٔ اندیس صفر است و مقدار ۵ در خانهٔ سوم قرار دارد. اندیس خانهٔ سوم ۲ است.",
      bridge: "قبل از انتخاب خانه، شمارهٔ جایگاه را بخوان.",
    },
  },
  read: {
    skill: "array.index.read",
    en: {
      title: "Read a value",
      objective: "Predict the value returned by an indexed read.",
      model: "`a[i]` reads the value in the cell with index `i`. For `a = [12, 4, 9]`, `a[1]` evaluates to 4. The index is the input to the read. The content of that cell is the result.",
      bridge: "Two cells can hold the same value. Use the index given by the expression.",
    },
    fa: {
      title: "خواندن مقدار",
      objective: "پیش‌بینی کن خواندن یک اندیس چه مقداری برمی‌گرداند.",
      model: "عبارت `a[i]` مقدار خانهٔ اندیس `i` را می‌خواند. اگر `a = [12, 4, 9]` باشد، نتیجهٔ `a[1]` برابر ۴ است. اندیس ورودی عملیات است و مقدار داخل آن خانه نتیجهٔ خواندن است.",
      bridge: "دو خانه ممکن است مقدار یکسان داشته باشند. اندیسی را دنبال کن که عبارت مشخص کرده است.",
    },
  },
  overwrite: {
    skill: "array.index.write",
    en: {
      title: "Write a value",
      objective: "Update exactly one existing cell by its index.",
      model: "An indexed assignment replaces the contents of an existing cell. For `a = [2, 4, 6]`, writing `a[1] = 9` produces `[2, 9, 6]`. The cells at indexes 0 and 2 keep their values and the length stays 3.",
      bridge: "Scan the other cells after your edit to check that only the target changed.",
    },
    fa: {
      title: "نوشتن مقدار",
      objective: "مقدار دقیقاً یک خانهٔ موجود را با اندیس آن عوض کن.",
      model: "انتساب با اندیس، مقدار یک خانهٔ موجود را جایگزین می‌کند. اگر `a = [2, 4, 6]` باشد، دستور `a[1] = 9` آرایه را به `[2, 9, 6]` تبدیل می‌کند. مقدار خانه‌های ۰ و ۲ ثابت می‌ماند و طول آرایه همچنان ۳ است.",
      bridge: "پس از ویرایش، خانه‌های دیگر را نگاه کن تا مطمئن شوی فقط همان خانه تغییر کرده است.",
    },
  },
  "last-index": {
    skill: "array.bounds.last-index",
    en: {
      title: "The last valid index",
      objective: "Find the last valid index of a nonempty array from its length.",
      model: "Length counts occupied cells. Indexes start at 0, so a nonempty array of length `n` ends at index `n - 1`. A three-cell array has indexes 0, 1 and 2. Knowing the length is enough to locate the last cell.",
      bridge: "For a one-cell array, try the same calculation using length 1.",
    },
    fa: {
      title: "آخرین اندیس معتبر",
      objective: "آخرین اندیس معتبر یک آرایهٔ غیرخالی را از روی طول آن پیدا کن.",
      model: "طول آرایه تعداد خانه‌های پُر را نشان می‌دهد. چون اندیس از صفر شروع می‌شود، آخرین اندیس آرایهٔ غیرخالی با طول `n` برابر `n - 1` است. برای مثال، آرایهٔ سه‌خانه‌ای اندیس‌های ۰، ۱ و ۲ دارد. برای تعیین آخرین اندیس، دانستن طول کافی است.",
      bridge: "همین محاسبه را برای آرایه‌ای با طول ۱ در نظر بگیر.",
    },
  },
  empty: {
    skill: "array.bounds.empty",
    en: {
      title: "The empty array",
      objective: "Check that an array has a first element before reading it.",
      model: "Reading index 0 requires at least one element. For an empty array, length is 0 and every index is outside the occupied range. Check `n > 0` first. That check still allows reading `[0]`, where 0 is an actual value.",
      bridge: "Use the number of elements for the check. The first value may itself be zero.",
    },
    fa: {
      title: "آرایهٔ خالی",
      objective: "پیش از خواندن اولین خانه بررسی کن که آرایه دست‌کم یک عضو داشته باشد.",
      model: "برای خواندن اندیس صفر، آرایه باید دست‌کم یک عضو داشته باشد. طول آرایهٔ خالی صفر است و هیچ خانهٔ پُری برای خواندن ندارد. ابتدا شرط `n > 0` را بررسی کن. آرایهٔ `[0]` طول یک دارد و مقدار اولین عضو آن صفر است.",
      bridge: "برای بررسی پیش‌شرط، تعداد اعضا را بخوان. مقدار اولین عضو می‌تواند صفر باشد.",
    },
  },
  "loop-bound": {
    skill: "array.traversal.loop-bound",
    en: {
      title: "The loop boundary",
      objective: "Use a zero-based loop condition that stops before the first invalid index.",
      model: "A traversal starting at `i = 0` visits a cell only while `i < n`. For length 2, indexes 0 and 1 satisfy the condition. At `i = 2` the loop stops before reading. The same condition gives an empty array zero visits.",
      bridge: "Check the last occupied index and the first index past it.",
    },
    fa: {
      title: "مرز حلقه",
      objective: "شرط یک حلقهٔ پیمایش را طوری تعیین کن که پیش از اولین اندیس نامعتبر متوقف شود.",
      model: "پیمایش با `i = 0` شروع می‌شود و تا وقتی `i < n` است، یک خانه را می‌خواند. برای آرایه‌ای با طول ۲، شرط برای اندیس‌های ۰ و ۱ برقرار است. در `i = 2` حلقه پیش از خواندن متوقف می‌شود. همین شرط برای آرایهٔ خالی هیچ خواندنی انجام نمی‌دهد.",
      bridge: "شرط را هم روی آخرین اندیس پُر و هم روی نخستین اندیس بعد از آن بررسی کن.",
    },
  },
  traversal: {
    skill: "array.traversal.trace",
    en: {
      title: "Trace a traversal",
      objective: "Determine the loop counter after a specified number of traversal steps.",
      model: "A trace records what happens at each step. With `i = 0`, one traversal step reads the current cell and then increments `i`. For `[7, 2, 4]`, after the first step, the cell at index 0 has been read and the next index is 1.",
      bridge: "Read the visited index and the next index as two different observations.",
    },
    fa: {
      title: "ردگیری پیمایش",
      objective: "مقدار شمارندهٔ حلقه را پس از تعداد مشخصی گام تعیین کن.",
      model: "ردگیری نشان می‌دهد در هر گام چه اتفاقی افتاده است. با شروع از `i = 0`، هر گام ابتدا خانهٔ فعلی را می‌خواند و سپس شمارنده را یک واحد زیاد می‌کند. در آرایهٔ `[7, 2, 4]`، پس از گام اول خانهٔ ۰ خوانده شده و اندیس بعدی ۱ است.",
      bridge: "اندیسی که خوانده شد و اندیس گام بعد را جداگانه بررسی کن.",
    },
  },
  "first-match": {
    skill: "array.search.first-match",
    en: {
      title: "The first match",
      objective: "Return the index of the first matching value when duplicates exist.",
      model: "A first-match search goes from the start toward the end. In `[6, 3, 6]`, searching for 6 returns index 0. That match satisfies the search contract, so the search has no need to test the second 6 at index 2.",
      bridge: "When a target appears more than once, use the earliest matching index.",
    },
    fa: {
      title: "اولین تطابق",
      objective: "در حضور مقدارهای تکراری، اندیس اولین تطابق را برگردان.",
      model: "جست‌وجوی اولین تطابق از ابتدای آرایه به سمت انتها پیش می‌رود. در آرایهٔ `[6, 3, 6]`، جست‌وجوی ۶ اندیس صفر را برمی‌گرداند. مقدار ۶ در اندیس ۲ هم هست. اولین تطابق برای پاسخ‌دادن به این جست‌وجو کافی است.",
      bridge: "وقتی مقدار هدف تکرار شده، اولین اندیسی را انتخاب کن که مقدار آن برابر هدف است.",
    },
  },
  comparisons: {
    skill: "array.search.comparison-count",
    en: {
      title: "Count comparisons",
      objective: "Count the equality checks shown in a linear-search trace.",
      model: "One comparison asks whether the current value equals the target. Searching for 4 in `[8, 1, 4, 0]` compares 8, 1 and 4, for three checks. Count the successful comparison as well as the unsuccessful ones. The first match ends the count.",
      bridge: "Keep the cell's index separate from the running count of equality checks.",
    },
    fa: {
      title: "شمارش مقایسه",
      objective: "تعداد بررسی‌های برابری را از روی ردگیری جست‌وجوی خطی بشمار.",
      model: "هر مقایسه بررسی می‌کند آیا مقدار فعلی با هدف برابر است. برای یافتن ۴ در آرایهٔ `[8, 1, 4, 0]`، سه مقدار ۸، ۱ و ۴ مقایسه می‌شوند. مقایسهٔ موفق را هم در شمارش بیاور. خانه‌های بعد از اولین تطابق مقایسه نمی‌شوند.",
      bridge: "عمل‌های برابری را یکی‌یکی بشمار. اندیس فقط جایگاه یک خانه را مشخص می‌کند.",
    },
  },
  "early-stop": {
    skill: "array.search.early-stop",
    en: {
      title: "Stop at the match",
      objective: "End a first-match search as soon as the target is found.",
      model: "In a first-match search, one equality check can finish the job. Searching for 5 in `[1, 5, 7, 9]` stops immediately after comparing the value at index 1. Indexes 2 and 3 never need to be read for this search.",
      bridge: "Look at the first successful comparison and what remains unvisited.",
    },
    fa: {
      title: "توقف زودهنگام",
      objective: "جست‌وجوی اولین تطابق را به‌محض پیداشدن مقدار هدف پایان بده.",
      model: "در جست‌وجوی اولین تطابق، یک بررسیِ برابریِ موفق کار را تمام می‌کند. جست‌وجوی ۵ در آرایهٔ `[1, 5, 7, 9]` بلافاصله پس از مقایسهٔ مقدار خانهٔ ۱ متوقف می‌شود. خانه‌های ۲ و ۳ دیگر برای پاسخ جست‌وجو خوانده نمی‌شوند.",
      bridge: "اولین مقایسهٔ موفق و خانه‌هایی را که هنوز خوانده نشده‌اند بررسی کن.",
    },
  },
  "absent-target": {
    skill: "array.search.absent",
    en: {
      title: "When the target is absent",
      objective: "Recognize exhaustion and return the search's agreed not-found value.",
      model: "If all values have been checked and none match, the trace has reached the end. This lab uses `-1` as its not-found result, since valid indexes start at 0. Searching for 8 in `[1, 4]` checks both values and returns `-1`.",
      bridge: "Check whether any equality test succeeded before reporting a result.",
    },
    fa: {
      title: "عضو غایب",
      objective: "پایان آرایه را تشخیص بده و مقدار قراردادی جست‌وجوی ناموفق را برگردان.",
      model: "اگر همهٔ خانه‌ها بررسی شده‌اند و هیچ مقداری برابر هدف نبوده، پیمایش به انتها رسیده است. این آزمایشگاه برای نتیجهٔ «پیدا نشد» از `-1` استفاده می‌کند. چون اندیس معتبر از صفر شروع می‌شود، این نتیجه با اندیس اشتباه نمی‌شود. جست‌وجوی ۸ در `[1, 4]` نتیجهٔ `-1` دارد.",
      bridge: "قبل از اعلام نتیجه، ببین آیا هیچ‌یک از بررسی‌های برابری موفق بوده است.",
    },
  },
  append: {
    skill: "array.edit.append",
    en: {
      title: "Append at the end",
      objective: "Append one value without shifting existing elements when space is available.",
      model: "When the array has spare capacity, appending writes into the first unused slot, at index `n`, and increases length by one. With two values `[3, 7]` in a buffer of capacity 4, appending 2 fills index 2 and leaves 3 and 7 where they were.",
      bridge: "Find the first unused slot and keep the existing prefix in place.",
    },
    fa: {
      title: "درج در انتها",
      objective: "وقتی ظرفیت آزاد هست، یک مقدار به انتها اضافه کن و جای اعضای قبلی را حفظ کن.",
      model: "وقتی آرایه ظرفیت آزاد دارد، افزودن به انتها مقدار جدید را در نخستین خانهٔ خالی، یعنی اندیس `n`، می‌نویسد و طول را یک واحد زیاد می‌کند. اگر آرایهٔ `[3, 7]` در بافری با ظرفیت ۴ باشد، افزودن مقدار ۲ خانهٔ اندیس ۲ را پُر می‌کند. جای ۳ و ۷ ثابت می‌ماند.",
      bridge: "اولین خانهٔ خالی را پیدا کن و خانه‌های پُر قبلی را سر جای خود نگه دار.",
    },
  },
  insert: {
    skill: "array.edit.insert-middle",
    en: {
      title: "Insert in the middle",
      objective: "Identify the elements that need to shift right for a middle insertion.",
      model: "Inserting at index `i` with spare space moves the old elements from `i` onward one slot right. In `[5, 9, 2]`, inserting 7 at index 1 moves 2 first, then 9. That opens index 1 without losing either value.",
      bridge: "Start at the last occupied slot so you do not overwrite a value still waiting to move.",
    },
    fa: {
      title: "درج در میانه",
      objective: "مشخص کن برای درج در میانه، کدام اعضا باید یک خانه به راست بروند.",
      model: "وقتی فضای آزاد داریم، درج در اندیس `i` اعضای فعلی از همان اندیس به بعد را یک خانه به راست می‌برد. در آرایهٔ `[5, 9, 2]` برای درج ۷ در اندیس ۱، ابتدا ۲ و بعد ۹ جابه‌جا می‌شوند. این ترتیب جا را باز می‌کند و مقدار قبلی هیچ خانه‌ای از بین نمی‌رود.",
      bridge: "از آخرین خانهٔ پُر شروع کن تا مقدار خانه‌ای که هنوز جابه‌جا نشده از بین نرود.",
    },
  },
  delete: {
    skill: "array.edit.delete-middle",
    en: {
      title: "Delete from the middle",
      objective: "Shift the following elements in order to close a deletion gap.",
      model: "Deleting a middle element leaves a gap. Move the next element one slot left and repeat from left to right, then reduce length by one. Removing index 1 from `[4, 7, 2, 9]` moves 2 and then 9, producing `[4, 2, 9]`.",
      bridge: "At each move, fill the gap with the value just to its right.",
    },
    fa: {
      title: "حذف در میانه",
      objective: "با جابه‌جایی مرتب اعضای بعدی، جای خالی یک حذف میانی را ببند.",
      model: "حذف یک عضو میانی جا خالی می‌گذارد. عضو بعدی را یک خانه به چپ بیاور و کار را از چپ به راست ادامه بده. سپس طول را یک واحد کم کن. در آرایهٔ `[4, 7, 2, 9]` پس از حذف اندیس ۱، ابتدا ۲ و سپس ۹ جابه‌جا می‌شوند و نتیجه `[4, 2, 9]` است.",
      bridge: "در هر گام، جای خالی را با مقدار خانهٔ بلافاصله سمت راست آن پُر کن.",
    },
  },
  growth: {
    skill: "array.capacity.grow",
    en: {
      title: "Grow the capacity",
      objective: "Trace the copy from a full buffer to a larger one.",
      model: "When all slots are occupied, an append needs a larger buffer. In this lab, growth doubles the capacity, copies the existing values in their original order, and then appends the new value. Growing a full two-slot buffer copies two values into a four-slot buffer before writing the new one.",
      bridge: "Watch which steps copy an old value and which step writes the new value.",
    },
    fa: {
      title: "رشد ظرفیت",
      objective: "کپی از یک بافر پُر به بافر بزرگ‌تر را گام‌به‌گام دنبال کن.",
      model: "وقتی تمام خانه‌ها پُرند، افزودن یک عضو به بافر بزرگ‌تری نیاز دارد. در این آزمایشگاه، ظرفیت دو برابر می‌شود. اعضای قبلی به همان ترتیب کپی می‌شوند و سپس مقدار جدید نوشته می‌شود. رشد یک بافر پُرِ دوخانه‌ای، ابتدا دو مقدار را به یک بافر چهارخانه‌ای کپی می‌کند.",
      bridge: "گام‌هایی را که مقدار قبلی را کپی می‌کنند و گامی را که مقدار جدید را می‌نویسد، جداگانه دنبال کن.",
    },
  },
  cost: {
    skill: "array.cost.shift-count",
    en: {
      title: "Cost and input size",
      objective: "Compare middle-insertion work at two array sizes by counting moves.",
      model: "With spare capacity, inserting at index `i` in an array of length `n` shifts `n - i` existing values. A chart of shifts at a fixed index isolates how the work changes as length grows. For position 1, a length of 3 shifts 2 values and a length of 5 shifts 4.",
      bridge: "Read the vertical axis as moves. Compare the number of existing cells at or after the insertion index.",
    },
    fa: {
      title: "هزینه و اندازهٔ ورودی",
      objective: "با شمردن جابه‌جایی‌ها، هزینهٔ درج میانی را برای دو اندازهٔ آرایه مقایسه کن.",
      model: "وقتی فضای آزاد داریم، درج در اندیس `i` در آرایه‌ای با طول `n` باعث جابه‌جایی `n - i` عضو قبلی می‌شود. نمودار برای یک اندیس ثابت نشان می‌دهد با بزرگ‌تر شدن آرایه، تعداد جابه‌جایی‌ها چطور تغییر می‌کند. برای اندیس ۱، طول ۳ دو جابه‌جایی و طول ۵ چهار جابه‌جایی دارد.",
      bridge: "محور عمودی تعداد جابه‌جایی را نشان می‌دهد. برای مقایسه، خانه‌های پُر از اندیس درج به بعد را بشمار.",
    },
  },
};
