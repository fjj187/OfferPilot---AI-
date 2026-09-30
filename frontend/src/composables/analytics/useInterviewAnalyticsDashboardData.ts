import { computed, onMounted, ref, watch } from "vue";

import { interviewAnalyticsDemoData } from "@/components/analytics/interviewAnalyticsDemoData";
import { useWorkbenchPersistence } from "@/composables/workspace/useWorkbenchPersistence";
import {
  fetchAnalyticsOverview,
  isAnalyticsOverviewApiAvailable,
} from "@/services/analytics/analytics-api";
import type { AnalyticsOverviewViewModel } from "@/types/analytics";
import type {
  InterviewAnalyticsDashboardData,
  InterviewAnalyticsTimeRange,
  InterviewAnalyticsTimeRangeOption,
  InterviewMetricTone,
  InterviewTrainingHeatmapDay,
  InterviewWeaknessRankItem,
} from "@/types/interview-analytics";
import type {
  PersistedInterviewSession,
  PersistedPracticeFocusArea,
  PersistedPracticeQuestionType,
  PersistedReportSummary,
  PersistedTopicKey,
} from "@/types/workbench";
import { mapAnalyticsOverviewToViewModel } from "@/utils/analyticsMapper";

const topicLabelMap: Record<PersistedTopicKey, string> = {
  vue3: "Vue 3",
  typescript: "TypeScript",
  engineering: "工程化",
  browser: "浏览器",
  performance: "性能优化",
  scenario: "场景题",
};

const focusAreaLabelMap: Record<PersistedPracticeFocusArea, string> = {
  structure: "结构表达",
  case_detail: "案例细节",
  result_metric: "结果指标",
  principle_depth: "原理追问",
};

const practiceQuestionTypeLabelMap: Record<
  PersistedPracticeQuestionType,
  string
> = {
  concept: "概念理解",
  code: "代码分析",
  scenario: "场景追问",
};

type AbilityFocusArea =
  | "structure"
  | "case_detail"
  | "result_metric"
  | "principle_depth";

const dayMs = 24 * 60 * 60 * 1000;

const timeRangeOptions: InterviewAnalyticsTimeRangeOption[] = [
  {
    value: "7d",
    label: "近 7 天",
  },
  {
    value: "30d",
    label: "近 30 天",
  },
  {
    value: "all",
    label: "全部",
  },
];

// 将分析分数取整并限制在 0 到 100 之间。
const clampScore = (score: number) =>
  Math.max(0, Math.min(100, Math.round(score)));

// 将日期文本解析为时间戳，无效日期返回 0。
const toTimestamp = (value?: string) => {
  if (!value) return 0;

  const timestamp = new Date(value).getTime();
  return Number.isNaN(timestamp) ? 0 : timestamp;
};

// 汇总已完成会话的时长并格式化为小时或分钟。
const formatDurationHours = (sessions: PersistedInterviewSession[]) => {
  const totalMs = sessions.reduce((sum, session) => {
    const start = toTimestamp(session.startedAt);
    const end = toTimestamp(session.finishedAt);
    return start && end && end > start ? sum + end - start : sum;
  }, 0);
  const hours = totalMs / 1000 / 60 / 60;

  if (hours >= 1) return `${hours.toFixed(1)} h`;
  return `${Math.round(hours * 60)} min`;
};

// 将日期格式化为用于统计分组的 YYYY-MM-DD 键。
const formatDateKey = (date: Date) => {
  const year = date.getFullYear();
  const month = `${date.getMonth() + 1}`.padStart(2, "0");
  const day = `${date.getDate()}`.padStart(2, "0");

  return `${year}-${month}-${day}`;
};

// 将日期格式化为热力图显示标签。
const formatDateLabel = (date: Date) => {
  const month = `${date.getMonth() + 1}`.padStart(2, "0");
  const day = `${date.getDate()}`.padStart(2, "0");

  return `${month}-${day}`;
};

// 根据完成率和弱项数量计算归一化训练评分。
const resolveCompletionScore = (
  answeredCount: number,
  totalCount: number,
  weaknessCount: number,
) => {
  const completionRate = totalCount > 0 ? answeredCount / totalCount : 0;
  return clampScore(64 + completionRate * 28 - Math.min(weaknessCount, 6) * 2);
};

// 按名称统计数量并按频次降序生成分布项。
const countByName = (items: string[]) => {
  const map = new Map<string, number>();

  items.forEach((name) => {
    map.set(name, (map.get(name) || 0) + 1);
  });

  return [...map.entries()]
    .map(([name, value]) => ({
      name,
      value,
    }))
    .sort((a, b) => b.value - a.value);
};

// 判断给定时间戳是否属于选定统计区间。
const isInTimeRange = (
  timestamp: number,
  range: InterviewAnalyticsTimeRange,
  now: number,
) => {
  if (range === "all") return true;
  if (!timestamp) return false;

  const days = range === "7d" ? 7 : 30;
  return timestamp >= now - days * dayMs;
};

// 按会话完成或开始时间筛选统计区间内的数据。
const filterSessionsByRange = (
  sessions: PersistedInterviewSession[],
  range: InterviewAnalyticsTimeRange,
  now: number,
) =>
  sessions.filter((session) => {
    const timestamp = toTimestamp(session.finishedAt || session.startedAt);
    return isInTimeRange(timestamp, range, now);
  });

// 按报告创建时间筛选统计区间内的数据。
const filterReportsByRange = (
  reports: PersistedReportSummary[],
  range: InterviewAnalyticsTimeRange,
  now: number,
) =>
  reports.filter((report) => {
    const timestamp = toTimestamp(report.createdAt);
    return isInTimeRange(timestamp, range, now);
  });

// 优先根据会话主题生成分布，无会话时回退到报告主题。
const buildTopicDistribution = (
  sessions: PersistedInterviewSession[],
  reports: PersistedReportSummary[],
) => {
  const sessionTopics = sessions.map(
    (session) => topicLabelMap[session.topic] || session.topic,
  );
  if (sessionTopics.length) return countByName(sessionTopics);

  return countByName(
    reports.map((report) => topicLabelMap[report.topic] || report.topic),
  );
};

// 校验字符串是否属于持久化题型联合类型。
const isPracticeQuestionType = (
  value: string,
): value is PersistedPracticeQuestionType =>
  value === "concept" || value === "code" || value === "scenario";

// 汇总报告中各类专项练习题型的数量。
const buildPracticeQuestionTypeDistribution = (
  reports: PersistedReportSummary[],
) => {
  return countByName(
    reports
      .map((report) => report.practicePlan?.questionType)
      .filter(
        (type): type is PersistedPracticeQuestionType =>
          Boolean(type) && isPracticeQuestionType(type),
      )
      .map((type) => practiceQuestionTypeLabelMap[type]),
  );
};

// 基于报告弱项和完成情况构造能力雷达数据。
const buildAbilityRadar = (
  reports: PersistedReportSummary[],
  sessions: PersistedInterviewSession[],
) => {
  const completedSessions = sessions.filter(
    (item) => item.status === "completed",
  );
  const answeredTotal = completedSessions.reduce(
    (sum, item) => sum + item.answeredCount,
    0,
  );
  const questionTotal = completedSessions.reduce(
    (sum, item) => sum + item.questionCount,
    0,
  );
  const completionScore =
    questionTotal > 0 ? clampScore((answeredTotal / questionTotal) * 100) : 76;
  const focusScores: Record<AbilityFocusArea, number[]> = {
    structure: [],
    case_detail: [],
    result_metric: [],
    principle_depth: [],
  };

  reports.forEach((report) => {
    report.weaknessFocusAreas?.forEach((area) => {
      focusScores[area]?.push(
        resolveCompletionScore(
          report.answeredCount,
          report.totalCount,
          report.weaknessTags.length,
        ),
      );
    });
  });

  return [
    {
      name: "表达能力",
      value: clampScore(
        (focusScores.case_detail[0] ?? completionScore) - reports.length,
      ),
      max: 100,
    },
    {
      name: "逻辑结构",
      value: clampScore(
        (focusScores.structure[0] ?? completionScore) -
          Math.min(reports.length * 2, 8),
      ),
      max: 100,
    },
    {
      name: "专业知识",
      value: clampScore(
        (focusScores.principle_depth[0] ?? completionScore) +
          Math.min(completedSessions.length, 8),
      ),
      max: 100,
    },
    {
      name: "岗位匹配",
      value: clampScore(
        (focusScores.result_metric[0] ?? completionScore) -
          Math.min(reports.length, 6),
      ),
      max: 100,
    },
    {
      name: "抗压能力",
      value: clampScore(
        completionScore -
          Math.min(reports.flatMap((item) => item.weaknessTags).length, 14),
      ),
      max: 100,
    },
    {
      name: "复盘吸收",
      value: clampScore(70 + Math.min(reports.length * 6, 24)),
      max: 100,
    },
  ];
};

// 优先用报告生成评分趋势，无报告时使用已完成会话。
const buildScoreTrend = (
  reports: PersistedReportSummary[],
  sessions: PersistedInterviewSession[],
) => {
  const reportPoints = reports
    .slice()
    .sort((a, b) => toTimestamp(a.createdAt) - toTimestamp(b.createdAt))
    .slice(-14)
    .map((report, index) => ({
      label: `第 ${index + 1} 次`,
      score: resolveCompletionScore(
        report.answeredCount,
        report.totalCount,
        report.weaknessTags.length,
      ),
      completedAt: report.createdAt,
    }));

  if (reportPoints.length) return reportPoints;

  return sessions
    .filter((item) => item.status === "completed")
    .sort((a, b) => toTimestamp(a.finishedAt) - toTimestamp(b.finishedAt))
    .slice(-14)
    .map((session, index) => ({
      label: `第 ${index + 1} 次`,
      score: resolveCompletionScore(
        session.answeredCount,
        session.questionCount,
        session.weaknessTags.length,
      ),
      completedAt: session.finishedAt,
    }));
};

// 合并报告与会话记录并生成最近活动列表。
const buildActivityFeed = (
  reports: PersistedReportSummary[],
  sessions: PersistedInterviewSession[],
) => {
  const reportActivities = reports.map((report) => ({
    id: `report-${report.id}`,
    title: "生成复盘报告",
    description:
      report.primaryWeakness || report.summaryHeadline || "完成一次训练复盘",
    timeText: "报告记录",
    type: "report" as const,
    timestamp: toTimestamp(report.createdAt),
  }));
  const sessionActivities = sessions.map((session) => ({
    id: `session-${session.id}`,
    title:
      session.status === "completed" ? "完成一场模拟面试" : "保存一场模拟面试",
    description: `${topicLabelMap[session.topic]} · ${session.answeredCount}/${session.questionCount} 题`,
    timeText: session.status === "completed" ? "训练完成" : "训练记录",
    type: "mock" as const,
    timestamp: toTimestamp(session.finishedAt || session.startedAt),
  }));

  return [...reportActivities, ...sessionActivities]
    .sort((a, b) => b.timestamp - a.timestamp)
    .slice(0, 5)
    .map((activity) => ({
      id: activity.id,
      title: activity.title,
      description: activity.description,
      timeText: activity.timeText,
      type: activity.type,
    }));
};

// 汇总报告和会话中的弱项并按出现次数生成排名。
const buildWeaknessRanking = (
  reports: PersistedReportSummary[],
  sessions: PersistedInterviewSession[],
): InterviewWeaknessRankItem[] => {
  const weaknessCounts = new Map<
    string,
    {
      value: number;
      details: Set<string>;
    }
  >();

  // 归并同名弱项并累计来源说明。
  const collect = (name: string, detail?: string) => {
    const normalizedName = name.trim();
    if (!normalizedName) return;

    const current = weaknessCounts.get(normalizedName) ?? {
      value: 0,
      details: new Set<string>(),
    };
    current.value += 1;
    if (detail) current.details.add(detail);
    weaknessCounts.set(normalizedName, current);
  };

  reports.forEach((report) => {
    const focusText = report.weaknessFocusAreas
      ?.map((area) => focusAreaLabelMap[area])
      .filter(Boolean)
      .join(" / ");

    report.weaknessTags.forEach((tag) =>
      collect(tag, focusText || report.primaryWeakness),
    );
    if (report.primaryWeakness) collect(report.primaryWeakness, focusText);
  });

  sessions.forEach((session) => {
    session.weaknessTags.forEach((tag) =>
      collect(tag, `${topicLabelMap[session.topic]} 训练记录`),
    );
  });

  const tones: InterviewMetricTone[] = ["red", "orange", "blue", "green"];

  return [...weaknessCounts.entries()]
    .sort((a, b) => b[1].value - a[1].value)
    .slice(0, 5)
    .map(([name, payload], index) => ({
      name,
      value: payload.value,
      detail: [...payload.details][0] || "来自本地训练弱项记录",
      tone: tones[index] ?? "blue",
    }));
};

// 统计最近 14 天的训练和报告数量，生成热力图数据。
const buildTrainingHeatmap = (
  sessions: PersistedInterviewSession[],
  reports: PersistedReportSummary[],
  now: number,
): InterviewTrainingHeatmapDay[] => {
  const dayCounts = new Map<string, number>();

  // 将有效日期对应的热力图日计数加一。
  const collect = (value?: string) => {
    const timestamp = toTimestamp(value);
    if (!timestamp) return;

    const dateKey = formatDateKey(new Date(timestamp));
    dayCounts.set(dateKey, (dayCounts.get(dateKey) || 0) + 1);
  };

  sessions.forEach((session) =>
    collect(session.finishedAt || session.startedAt),
  );
  reports.forEach((report) => collect(report.createdAt));

  return Array.from(
    {
      length: 14,
    },
    (_, index) => {
      const date = new Date(now - (13 - index) * dayMs);
      const dateKey = formatDateKey(date);

      return {
        date: dateKey,
        label: formatDateLabel(date),
        value: dayCounts.get(dateKey) || 0,
      };
    },
  );
};

// 将本地会话和报告汇总为仪表盘统一数据结构。
const buildDashboardData = (
  sessions: PersistedInterviewSession[],
  reports: PersistedReportSummary[],
  now: number,
): InterviewAnalyticsDashboardData => {
  const completedSessions = sessions.filter(
    (item) => item.status === "completed",
  );
  const scoreTrend = buildScoreTrend(reports, sessions);
  const averageScore = scoreTrend.length
    ? Math.round(
        scoreTrend.reduce((sum, item) => sum + item.score, 0) /
          scoreTrend.length,
      )
    : 0;
  const weaknessCount = new Set(reports.flatMap((item) => item.weaknessTags))
    .size;

  return {
    metrics: [
      {
        key: "mock-count",
        label: "累计面试",
        value: `${sessions.length} 场`,
        trendText: `${completedSessions.length} 场已完成`,
        tone: "blue",
      },
      {
        key: "practice-time",
        label: "训练时长",
        value: formatDurationHours(completedSessions),
        trendText: "按本地会话估算",
        tone: "green",
      },
      {
        key: "average-score",
        label: "平均评分",
        value: averageScore ? `${averageScore} 分` : "暂无",
        trendText: scoreTrend.length
          ? `基于 ${scoreTrend.length} 次记录`
          : "等待完成训练",
        tone: "orange",
      },
      {
        key: "weakness-tags",
        label: "弱项标签",
        value: `${weaknessCount} 个`,
        trendText: reports.length ? "来自复盘报告" : "暂无复盘报告",
        tone: "red",
      },
    ],
    abilityRadar: buildAbilityRadar(reports, sessions),
    scoreTrend,
    topicDistribution: buildTopicDistribution(sessions, reports),
    practiceQuestionTypeDistribution:
      buildPracticeQuestionTypeDistribution(reports),
    weaknessRanking: buildWeaknessRanking(reports, sessions),
    trainingHeatmap: buildTrainingHeatmap(sessions, reports, now),
    activityFeed: buildActivityFeed(reports, sessions),
  };
};

// 组合远端、本地或演示数据并提供仪表盘筛选与刷新状态。
export const useInterviewAnalyticsDashboardData = () => {
  const { loadInterviewSessions, loadReportSummaries } =
    useWorkbenchPersistence();

  const selectedTimeRange = ref<InterviewAnalyticsTimeRange>("30d");
  const remoteOverview = ref<AnalyticsOverviewViewModel | null>(null);
  const loading = ref(false);
  const error = ref("");
  // 获取当前时间供时间区间筛选和热力图生成使用。
  const currentTimestamp = computed(() => Date.now());
  // 从持久化层读取本地面试会话。
  const sessions = computed(() => loadInterviewSessions());
  // 从持久化层读取本地报告摘要。
  const reports = computed(() => loadReportSummaries());
  // 判断本地是否存在任一类分析数据。
  const hasLocalAnalyticsData = computed(() =>
    Boolean(sessions.value.length || reports.value.length),
  );
  // 根据所选时间范围筛选本地会话。
  const filteredSessions = computed(() =>
    filterSessionsByRange(
      sessions.value,
      selectedTimeRange.value,
      currentTimestamp.value,
    ),
  );
  // 根据所选时间范围筛选本地报告。
  const filteredReports = computed(() =>
    filterReportsByRange(
      reports.value,
      selectedTimeRange.value,
      currentTimestamp.value,
    ),
  );
  // 判断所选区间内是否存在可用于分析的数据。
  const hasFilteredAnalyticsData = computed(() =>
    Boolean(filteredSessions.value.length || filteredReports.value.length),
  );
  // 判断远端接口是否已返回概览结果。
  const hasRemoteAnalyticsResponse = computed(() =>
    Boolean(remoteOverview.value),
  );
  // 判断远端概览结果是否包含仪表盘数据。
  const hasRemoteAnalyticsData = computed(() =>
    Boolean(remoteOverview.value?.dashboardData),
  );
  // 标记当前大屏数据来自远端、本地还是演示数据。
  const dataSource = computed(() => {
    if (hasRemoteAnalyticsResponse.value) return "remote";
    if (hasFilteredAnalyticsData.value) return "local";
    return "demo";
  });
  // 生成当前统计时间范围的展示文案。
  const selectedTimeRangeText = computed(() => {
    if (hasRemoteAnalyticsResponse.value) {
      return (
        timeRangeOptions.find((item) => item.value === selectedTimeRange.value)
          ?.label ?? "全部"
      );
    }
    if (!hasLocalAnalyticsData.value) return "演示数据";
    return (
      timeRangeOptions.find((item) => item.value === selectedTimeRange.value)
        ?.label ?? "全部"
    );
  });
  // 优先返回远端数据，其次本地汇总，无数据时使用演示数据。
  const dashboardData = computed(() => {
    if (hasRemoteAnalyticsResponse.value) {
      return remoteOverview.value?.dashboardData;
    }

    return hasFilteredAnalyticsData.value
      ? buildDashboardData(
          filteredSessions.value,
          filteredReports.value,
          currentTimestamp.value,
        )
      : interviewAnalyticsDemoData;
  });
  // 请求远端分析数据并统一处理加载、成功和失败状态。
  const reloadDashboardData = async () => {
    if (!isAnalyticsOverviewApiAvailable()) return;

    loading.value = true;
    error.value = "";

    try {
      remoteOverview.value = mapAnalyticsOverviewToViewModel(
        await fetchAnalyticsOverview({
          range: selectedTimeRange.value,
        }),
      );
    } catch (requestError) {
      remoteOverview.value = null;
      error.value =
        requestError instanceof Error
          ? requestError.message
          : "训练数据加载失败";
    } finally {
      loading.value = false;
    }
  };

  onMounted(() => {
    void reloadDashboardData();
  });

  watch(selectedTimeRange, () => {
    void reloadDashboardData();
  });

  return {
    dataSource,
    dashboardData,
    error,
    generatedAt: computed(() => remoteOverview.value?.generatedAt),
    hasFilteredAnalyticsData,
    hasLocalAnalyticsData,
    hasRemoteAnalyticsData,
    hasRemoteAnalyticsResponse,
    loading,
    reloadDashboardData,
    selectedTimeRange,
    selectedTimeRangeText,
    timeRangeOptions,
  };
};
