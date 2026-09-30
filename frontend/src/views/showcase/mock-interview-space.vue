<script lang="tsx" setup>
import type { CSSProperties } from "vue";
import type {
  PersistedInterviewFeedbackStyle,
  PersistedMockSessionConfig,
  PersistedPracticePlan,
  PersistedReportSummary,
  PersistedTopicKey,
} from "@/types/workbench";
import {
  isInterviewReportApiAvailable,
  listRemoteInterviewReports,
} from "@/services/interview/interview-report-api";
import SpaceContentPanel from "@/components/showcase/mock-interview-space/SpaceContentPanel.vue";
import SpaceHeader from "@/components/showcase/mock-interview-space/SpaceHeader.vue";
import SpaceGpuBackdrop from "@/components/showcase/mock-interview-space/SpaceGpuBackdrop.vue";
import {
  areMockInterviewSpacePlanetTexturesReady,
  preloadMockInterviewSpacePlanetTextures,
} from "@/services/showcase/mock-interview-space-planet-preload";
import router from "@/router";
import { useRoute } from "vue-router";
import SpaceOrbitNav from "@/components/showcase/mock-interview-space/SpaceOrbitNav.vue";
import SpaceReportPreviewModal from "@/components/showcase/mock-interview-space/SpaceReportPreviewModal.vue";
import SpaceScrollCapsule from "@/components/showcase/mock-interview-space/SpaceScrollCapsule.vue";
import SpaceVisualStage from "@/components/showcase/mock-interview-space/SpaceVisualStage.vue";
import { scenes } from "@/constants/showcase/mockInterviewSpaceScenes";
import { useInterviewStream } from "@/composables/interview/useInterviewStream";
import { useLibraryWorkspaceState } from "@/composables/workspace/useLibraryWorkspaceState";
import { useMockInterviewFlow } from "@/composables/showcase/useMockInterviewFlow";
import { useMockInterviewSpaceMockState } from "@/composables/showcase/useMockInterviewSpaceMockState";
import { useMockInterviewSpaceOrbit } from "@/composables/showcase/useMockInterviewSpaceOrbit";
import { useMockInterviewSpaceReportHydration } from "@/composables/showcase/useMockInterviewSpaceReportHydration";
import { useMockInterviewSpaceReportScene } from "@/composables/showcase/useMockInterviewSpaceReportScene";
import { useMockInterviewSpaceScroll } from "@/composables/showcase/useMockInterviewSpaceScroll";
import { useOverviewLaunchState } from "@/composables/workspace/useOverviewLaunchState";
import { useWorkbenchPersistence } from "@/composables/workspace/useWorkbenchPersistence";
import type { MaterialGroupCompileOptions } from "@/types/material";
import { useMaterialQuestionPoolState } from "@/composables/showcase/useMaterialQuestionPoolState";
import {
  buildMaterialQuestionGroup,
  defaultMaterialGroupCompileOptions,
} from "@/services/material/material-question-group-builder";
import {
  buildMaterialTopicTabs,
  filterMaterialQuestionsByTopic,
} from "@/services/material/material-question-topics";
import type { PracticeGroupCompileOptions } from "@/types/practice-pool";
import { usePracticeQuestionPoolState } from "@/composables/showcase/usePracticeQuestionPoolState";
import { useEnabledModels } from "@/composables/model/useEnabledModels";
import {
  buildPracticeQuestionGroup,
  defaultPracticeGroupCompileOptions,
} from "@/services/practice/practice-question-group-builder";
import { interviewTopics } from "@/views/workbench/mock-interview.data";

interface OrbitSlot {
  left: number;
  top: number;
  visible: boolean;
}

const route = useRoute();

const isWelcomeEntranceInitial = route.query.welcome === "1";
const isCosmosEntrancePending = ref(isWelcomeEntranceInitial);
const isCosmosContentRevealed = ref(!isWelcomeEntranceInitial);
const isPlanetTexturesReady = ref(areMockInterviewSpacePlanetTexturesReady());

// 确保星球纹理已预加载后再显示宇宙视觉层。
const ensurePlanetTexturesReady = async () => {
  if (isPlanetTexturesReady.value) return;
  await preloadMockInterviewSpacePlanetTextures();
  isPlanetTexturesReady.value = true;
};

const isCosmosChromeReady = computed(() => !isCosmosEntrancePending.value);

const {
  messages: mockMessages,
  isStreaming: isMockStreaming,
  streamError: mockStreamError,
  streamMode: mockStreamMode,
  streamModeLabel: mockStreamModeLabel,
  streamConnectionHint: mockStreamConnectionHint,
  streamRecoveryHint: mockStreamRecoveryHint,
  canRetryStream: canRetryMockStream,
  retryActionLabel: retryMockActionLabel,
  scrollVersion: mockScrollVersion,
  setActiveSessionId,
  setActiveThreadId,
  appendUserMessage,
  appendSystemMessage,
  startStream: startMockStream,
  retryStream: retryMockStream,
  stopStream: stopMockStream,
  clearMessages: clearMockMessages,
} = useInterviewStream();

const topicLabelMap = interviewTopics.reduce<Record<string, string>>(
  (map, item) => {
    map[item.key] = item.label;
    return map;
  },
  {},
);

const {
  loadWorkbenchContext,
  getReportSummaryBySessionId,
  loadReportSummaries,
  saveWorkbenchContext,
} = useWorkbenchPersistence();

const sceneIdBySourcePage: Record<string, string> = {
  overview: "overview",
  library: "library",
  "mock-interview-space": "mock",
  practice: "feedback",
  report: "report",
};

const sourcePageBySceneId: Record<string, string> = {
  overview: "overview",
  library: "library",
  mock: "mock-interview-space",
  feedback: "practice",
  report: "report",
};

const validSceneIds = new Set(scenes.map((scene) => scene.id));

// 校验并归一化路由中的场景参数。
const normalizeRouteSceneQuery = (sceneQuery: unknown) => {
  const rawSceneId = Array.isArray(sceneQuery) ? sceneQuery[0] : sceneQuery;
  if (typeof rawSceneId !== "string") return null;
  return validSceneIds.has(rawSceneId) ? rawSceneId : null;
};

// 从当前路由查询参数解析有效场景标识。
const resolveSceneIdFromRouteQuery = () =>
  normalizeRouteSceneQuery(route.query.scene);

// 归一化可能为数组或字符串的会话类路由参数。
const normalizeRouteSessionIdQuery = (sessionIdQuery: unknown) => {
  const rawSessionId = Array.isArray(sessionIdQuery)
    ? sessionIdQuery[0]
    : sessionIdQuery;
  if (typeof rawSessionId !== "string") return "";
  return rawSessionId.trim();
};

// 读取路由中的报告会话标识。
const resolveReportSessionIdFromRouteQuery = () =>
  normalizeRouteSessionIdQuery(route.query.reportSessionId);
// 读取路由中的模拟面试会话标识。
const resolveMockSessionIdFromRouteQuery = () =>
  normalizeRouteSessionIdQuery(route.query.mockSessionId);
// 读取路由中的面试线程标识。
const resolveThreadIdFromRouteQuery = () =>
  normalizeRouteSessionIdQuery(route.query.threadId);

const remoteReportSummaries = ref<PersistedReportSummary[]>([]);
const remoteReportsLoaded = ref(false);

// 合并本地与远端报告摘要，并按创建时间倒序排列。
const mergeReportSummaries = () => {
  const summaryMap = new Map<string, PersistedReportSummary>();
  loadReportSummaries().forEach((item) => {
    summaryMap.set(item.sessionId, item);
  });
  if (remoteReportsLoaded.value) {
    remoteReportSummaries.value.forEach((item) => {
      summaryMap.set(item.sessionId, item);
    });
  }
  return [...summaryMap.values()].sort((prev, next) => {
    return (
      new Date(next.createdAt).getTime() - new Date(prev.createdAt).getTime()
    );
  });
};

// 加载远端报告摘要并记录请求完成状态。
const loadRemoteReportSummaries = async () => {
  if (!isInterviewReportApiAvailable()) {
    remoteReportsLoaded.value = true;
    return;
  }
  try {
    remoteReportSummaries.value = await listRemoteInterviewReports();
  } catch {
    remoteReportSummaries.value = [];
  } finally {
    remoteReportsLoaded.value = true;
  }
};

const {
  activeTopic,
  activeDocument,
  currentMode,
  currentSourceKey,
  currentSourceLabel,
  currentModeLabel,
  currentTopicLabel,
  inProgressSession,
  latestCompletedSession,
  latestReportSummary,
  progressPercent: overviewProgressPercent,
  statusLabel: overviewStatusLabel,
  summaryItems: overviewSummaryItems,
  primaryActionLabel: overviewPrimaryActionLabel,
} = useOverviewLaunchState({
  resolveReportSummaries: mergeReportSummaries,
});
const currentWorkbenchContext = computed(() => loadWorkbenchContext());
const shouldAutoEnterMockFullscreen = computed(() =>
  Boolean(currentWorkbenchContext.value?.autoEnterFullscreen),
);

const {
  enabledModels,
  isLoadingEnabledModels,
  selectedModelDisplayName,
  selectedModelId,
  updateSelectedModelId,
} = useEnabledModels({
  enabled: () => true,
  initialSelectedModelId: currentWorkbenchContext.value?.selectedModelId || "",
});
const initialSceneId = resolveSceneIdFromRouteQuery() || "overview";
const initialSceneIndex = scenes.findIndex(
  (scene) => scene.id === initialSceneId,
);
const overviewAnalyticsSuspended = ref(initialSceneId !== "overview");

const {
  refFileInput,
  refFolderInput,
  filterTabs: libraryFilterTabs,
  customCategoryLabels: libraryCustomCategoryLabels,
  sourceLabelMap: librarySourceLabelMap,
  topicLabelMap: libraryTopicLabelMap,
  activeFilter: libraryActiveFilter,
  documentList: libraryDocumentList,
  filteredDocuments,
  selectedDocumentId,
  setSelectedDocumentId,
  selectedDocument,
  showImportFeedback,
  importFeedbackText,
  workspaceTitle: libraryWorkspaceTitle,
  workspaceDesc: libraryWorkspaceDesc,
  nextStepTitle: libraryNextStepTitle,
  nextStepDesc: libraryNextStepDesc,
  derivedStats: libraryDerivedStats,
  formatBytes: formatLibraryBytes,
  pickFiles: pickLibraryFiles,
  pickFolder: pickLibraryFolder,
  handleFileChange: handleLibraryFileChange,
  updateDocumentCategories: updateLibraryDocumentCategories,
  removeDocument: removeLibraryDocument,
} = useLibraryWorkspaceState({
  preferredTopic: activeTopic,
  preferredSource: currentSourceKey,
});

const currentTrainingDocument = computed(
  () => selectedDocument.value || activeDocument.value,
);

const materialCompileOptions = ref<MaterialGroupCompileOptions>(
  defaultMaterialGroupCompileOptions(),
);
const materialTopicFilter = ref<PersistedTopicKey | "all">("all");

// 将资料题目筛选状态转换为题组构建所需的过滤参数。
const resolveMaterialTopicFilter = (): PersistedTopicKey[] | undefined => {
  if (materialTopicFilter.value === "all") return undefined;
  return [materialTopicFilter.value];
};
const {
  poolVersion: materialPoolVersion,
  resolvePoolForDocument,
  getPoolStatusLabel,
  prepareMaterialQuestions,
  touchPoolVersion: touchMaterialPoolVersion,
} = useMaterialQuestionPoolState(
  (documentId) =>
    libraryDocumentList.value.find((item) => item.id === documentId) || null,
);

const selectedMaterialPool = computed(() => {
  void materialPoolVersion.value;
  return resolvePoolForDocument(currentTrainingDocument.value);
});

const librarySceneDerivedStats = computed(() => {
  void materialPoolVersion.value;

  return libraryDerivedStats.value.map((item) => {
    if (!item.label.includes("练习题")) return item;

    const questionTotal = libraryDocumentList.value.reduce((sum, doc) => {
      const pool = resolvePoolForDocument(doc);
      return sum + (pool?.questions.length ?? 0);
    }, 0);

    return {
      ...item,
      value: String(questionTotal),
      note:
        questionTotal > 0
          ? "跨全部资料汇总，右侧可选题开练"
          : "选中资料并点击「生成练习题」后汇总",
    };
  });
});

const materialPreviewCompileOptions = computed(() => ({
  count: materialCompileOptions.value.count,
  orderMode: materialCompileOptions.value.orderMode,
  shuffleSeed: materialCompileOptions.value.shuffleSeed ?? 0,
  difficultyFilter: materialCompileOptions.value.difficultyFilter,
  singleDifficulty: materialCompileOptions.value.singleDifficulty,
  topicFilter: resolveMaterialTopicFilter(),
}));

const materialGroupPreview = computed(() => {
  const pool = selectedMaterialPool.value;
  const document = currentTrainingDocument.value;
  const compileOptions = materialPreviewCompileOptions.value;
  if (!pool || pool.status !== "ready" || !document) return null;
  return buildMaterialQuestionGroup(pool, compileOptions, document.name);
});

const materialPoolStatusLabel = computed(() =>
  getPoolStatusLabel(selectedMaterialPool.value),
);
const materialIsPreparing = computed(
  () => selectedMaterialPool.value?.status === "preparing",
);
const canStartMaterialMock = computed(
  () =>
    selectedMaterialPool.value?.status === "ready" &&
    Boolean(materialGroupPreview.value?.group.items.length),
);

const materialPreviewItems = computed(
  () =>
    materialGroupPreview.value?.group.items.map((item, index) => ({
      order: index + 1,
      questionId: item.questionId,
      title: item.title,
      difficulty: item.difficulty || "medium",
      matchReason:
        typeof item.matchReason === "string"
          ? item.matchReason
          : String(item.matchReason),
    })) || [],
);

const materialPreviewSignature = computed(() => {
  const compileOptions = materialPreviewCompileOptions.value;
  const itemSignature = materialPreviewItems.value
    .map((item) => `${item.order}:${item.questionId}`)
    .join("|");
  return `${compileOptions.count}:${compileOptions.orderMode}:${compileOptions.shuffleSeed}:${materialTopicFilter.value}|${itemSignature}`;
});

const materialPoolQuestionTotal = computed(() =>
  selectedMaterialPool.value?.status === "ready"
    ? selectedMaterialPool.value.questions.length
    : 0,
);

const materialDefaultGenerateLimit = 20;

const materialTopicTabs = computed(() => {
  const pool = selectedMaterialPool.value;
  if (!pool || pool.status !== "ready") return [];
  return buildMaterialTopicTabs(pool.questions);
});

const materialFilteredQuestionTotal = computed(() => {
  const pool = selectedMaterialPool.value;
  if (!pool || pool.status !== "ready") return 0;
  if (materialTopicFilter.value === "all") return pool.questions.length;
  return filterMaterialQuestionsByTopic(pool.questions, [
    materialTopicFilter.value,
  ]).length;
});

const materialPreviewCount = computed(() => materialPreviewItems.value.length);

const materialCompileCountMax = computed(() => {
  const pool = selectedMaterialPool.value;
  const generatedCount = materialFilteredQuestionTotal.value;
  const seedCount = pool?.resourceQuestionMeta?.seedCount || 0;
  return Math.max(
    1,
    generatedCount,
    seedCount,
    materialCompileOptions.value.count,
    materialDefaultGenerateLimit,
  );
});

const materialOrderMode = computed(
  () => materialCompileOptions.value.orderMode,
);
const materialTopicFilterValue = computed(() => materialTopicFilter.value);

const materialGroupShortfallText = computed(() => {
  if (!materialGroupPreview.value?.isShortfall) return "";
  return `题库不足，仅找到 ${materialGroupPreview.value.actualCount} / ${materialGroupPreview.value.requestedCount} 题。`;
});

const currentContextDocument = computed(() => {
  const activeDocumentId =
    currentWorkbenchContext.value?.activeDocumentId || "";
  if (!activeDocumentId) return null;
  return (
    libraryDocumentList.value.find((item) => item.id === activeDocumentId) ||
    null
  );
});

watch(selectedModelId, (nextModelId) => {
  const normalizedModelId = nextModelId.trim();
  if (
    (currentWorkbenchContext.value?.selectedModelId || "") === normalizedModelId
  ) {
    return;
  }

  const context = loadWorkbenchContext();
  saveWorkbenchContext({
    activeTopic: context?.activeTopic || activeTopic.value,
    activeDocumentId: context?.activeDocumentId || "",
    selectedModelId: normalizedModelId || undefined,
    currentMode: context?.currentMode || currentMode.value,
    sourcePage: context?.sourcePage || "overview",
    practicePlan: context?.practicePlan || null,
    mockEntryMode: context?.mockEntryMode || "direct",
    mockSessionConfig: context?.mockSessionConfig || null,
  });
});

const mockSessionIdOverride = computed(() => {
  if (resolveSceneIdFromRouteQuery() !== "mock") return "";
  return resolveMockSessionIdFromRouteQuery();
});

const mockThreadIdOverride = computed(() => {
  if (resolveSceneIdFromRouteQuery() !== "mock") return "";
  if (!resolveMockSessionIdFromRouteQuery()) return "";
  return resolveThreadIdFromRouteQuery();
});

const {
  currentGuide,
  currentFeedbackStyle,
  currentMockSessionConfig,
  hasNextMockFollowUp,
  hasMockSetup,
  currentPracticePlan,
  currentSessionId,
  displayAllMessages,
  displayMessages,
  answeredCount: mockAnsweredCount,
  currentQuestionPosition: mockCurrentQuestionPosition,
  isMockAwaitingSetup,
  mockAnswerDraft,
  mockSessionStatusText,
  totalCount: mockTotalCount,
  generatedThreadCount,
  mockPanelMeta,
  questionThreads: mockQuestionThreads,
  allQuestionThreads: mockAllQuestionThreads,
  activeQuestionThread,
  activeQuestionInstruction,
  activeMockHintLabel,
  activeMockHintText,
  activeQuestionReference,
  activeQuestionThreadId,
  primaryQuestion,
  clearMockAnswer,
  clearMockHistory,
  finalizeFinishedMockSession,
  finishMockSession,
  hasRestorableHistoryPreview,
  historyPreviewSessionId,
  historyPreviewActiveThreadId,
  isMockCurrentSubmitted,
  exitHistoryPreview,
  openHistoryPreviewBySession,
  openLatestHistoryPreview,
  rotateMockFollowUp,
  selectQuestionThread,
  submitMockAnswer,
  updateFeedbackStyle,
} = useMockInterviewSpaceMockState({
  isStreaming: isMockStreaming,
  activeDocument: currentContextDocument,
  messages: mockMessages,
  selectedModelId,
  mockSessionIdOverride,
  mockThreadIdOverride,
  setActiveSessionId,
  setActiveThreadId,
  appendUserMessage,
  appendSystemMessage,
  startStream: startMockStream,
  clearMessages: clearMockMessages,
});

const displayedLibraryDocuments = ref([...filteredDocuments.value]);
const isLibraryListVisible = ref(true);
const libraryPageSize = 5;
const libraryCurrentPage = ref(1);
let libraryListTransitionTimer: ReturnType<typeof setTimeout> | null = null;

const libraryPageCount = computed(() => {
  return Math.max(
    1,
    Math.ceil(filteredDocuments.value.length / libraryPageSize),
  );
});

const pagedLibraryDocuments = computed(() => {
  const startIndex = (libraryCurrentPage.value - 1) * libraryPageSize;
  return filteredDocuments.value.slice(
    startIndex,
    startIndex + libraryPageSize,
  );
});

// 更新资料列表并可选执行淡出后替换的过渡效果。
const syncDisplayedLibraryDocuments = (
  nextList: typeof filteredDocuments.value,
  animate = true,
) => {
  if (libraryListTransitionTimer) {
    window.clearTimeout(libraryListTransitionTimer);
    libraryListTransitionTimer = null;
  }

  if (!animate) {
    displayedLibraryDocuments.value = [...nextList];
    isLibraryListVisible.value = true;
    return;
  }

  isLibraryListVisible.value = false;
  libraryListTransitionTimer = window.setTimeout(() => {
    displayedLibraryDocuments.value = [...nextList];
    isLibraryListVisible.value = true;
    libraryListTransitionTimer = null;
  }, 180);
};

watch(
  filteredDocuments,
  (nextList, previousList) => {
    const nextPageCount = Math.max(
      1,
      Math.ceil(nextList.length / libraryPageSize),
    );

    if (libraryCurrentPage.value > nextPageCount) {
      libraryCurrentPage.value = nextPageCount;
    }

    const shouldAnimate = Boolean(previousList);
    syncDisplayedLibraryDocuments(pagedLibraryDocuments.value, shouldAnimate);
  },
  {
    immediate: true,
    deep: true,
  },
);

watch(libraryActiveFilter, () => {
  libraryCurrentPage.value = 1;
});

watch(libraryCurrentPage, () => {
  syncDisplayedLibraryDocuments(pagedLibraryDocuments.value);
});

watch(selectedDocumentId, () => {
  touchMaterialPoolVersion();
});

const activeInterviewDocumentMeta = computed(() => {
  const document = currentContextDocument.value;
  if (!document) return [];
  return [
    `资料: ${document.name}`,
    `类型: ${document.type.toUpperCase()}`,
    `主题: ${currentTopicLabel.value}`,
  ];
});

const mockQuestionPrompt = computed(() => {
  if (isMockAwaitingSetup.value) return "";
  if (activeQuestionInstruction.value) return activeQuestionInstruction.value;
  return (
    activeQuestionThread.value?.prompt || primaryQuestion.value?.prompt || ""
  );
});
const mockHintText = computed(() => {
  if (isMockAwaitingSetup.value) return "";
  return activeMockHintText.value;
});
const mockHintLabel = computed(() => {
  if (isMockAwaitingSetup.value) return "作答建议";
  return activeMockHintLabel.value;
});

// 从合并摘要和本地持久化记录中查找报告摘要。
const getLocalReportSummaryBySessionId = (sessionId: string) => {
  return (
    mergeReportSummaries().find((item) => item.sessionId === sessionId) ||
    getReportSummaryBySessionId(sessionId) ||
    undefined
  );
};

const reportSessionIdOverride = computed(() => {
  if (resolveSceneIdFromRouteQuery() !== "report") return "";
  return resolveReportSessionIdFromRouteQuery();
});

const reportTargetSession = computed(
  () => latestCompletedSession.value || inProgressSession.value || null,
);

const { reportAnswerSnapshotFromRemote, resolveReportSummary } =
  useMockInterviewSpaceReportHydration({
    reportSession: computed(() => {
      if (resolveSceneIdFromRouteQuery() !== "report") return null;
      return reportTargetSession.value;
    }),
    reportSessionIdOverride,
    getLocalReportSummary: getLocalReportSummaryBySessionId,
  });

// 通过报告状态组合函数解析指定会话的最终报告摘要。
const getMergedReportSummaryBySessionId = (sessionId: string) =>
  resolveReportSummary(sessionId);

// 打开最新的模拟面试历史；无历史时提示用户。
const handleMockOpenHistory = () => {
  if (openLatestHistory()) return;
  window.$ModalMessage?.warning?.("当前无对话历史", {
    duration: 2200,
    closable: false,
  });
};
// 清理面试历史和远端报告，并反馈执行结果。
const handleClearMockHistory = async () => {
  try {
    await clearAllMockHistory();
    await loadRemoteReportSummaries();
    window.$ModalMessage?.success?.("对话历史已清空", {
      duration: 2200,
      closable: false,
    });
  } catch (error) {
    console.warn("[mock-interview-space] clear history failed:", error);
    window.$ModalMessage?.error?.(
      "清空对话历史失败，请确认后端服务可用后重试",
      {
        duration: 2800,
        closable: false,
      },
    );
  }
};
const {
  reportAnswerSnapshot,
  reportQuestionReviews,
  reportFocusAreas,
  reportHeaderMeta,
  reportLatestHistory,
  reportOverviewStats,
  reportPrimaryWeakness,
  reportSceneSummary,
  reportSnapshotItems,
  reportSummaryBody,
  reportSummaryHeadline,
  reportSuggestionList,
  reportWeaknessTags,
} = useMockInterviewSpaceReportScene({
  activeDocument: currentContextDocument,
  currentModeLabel,
  currentSourceLabel,
  currentTopicLabel,
  inProgressSession,
  latestCompletedSession,
  latestReportSummary,
  reportSessionIdOverride,
  getReportSummaryBySessionId: getMergedReportSummaryBySessionId,
  loadReportSummaries: mergeReportSummaries,
  reportAnswerSnapshotFromRemote,
});

const practiceCompileOptions = ref<PracticeGroupCompileOptions>(
  defaultPracticeGroupCompileOptions(),
);

const {
  poolVersion: practicePoolVersion,
  resolvePoolForSession,
  getPoolStatusLabel: getPracticePoolStatusLabel,
  isPracticePoolStale,
  preparePracticeQuestions,
} = usePracticeQuestionPoolState();

const selectedPracticePool = computed(() => {
  void practicePoolVersion.value;
  const sessionId = reportSceneSummary.value?.sessionId || "";
  if (!sessionId) return null;
  return resolvePoolForSession(sessionId, reportSceneSummary.value);
});

const practicePoolStaleText = computed(() =>
  isPracticePoolStale(selectedPracticePool.value)
    ? selectedPracticePool.value?.errorMessage || ""
    : "",
);

const practicePreviewCompileOptions = computed(() => ({
  count: practiceCompileOptions.value.count,
  orderMode: practiceCompileOptions.value.orderMode,
  shuffleSeed: practiceCompileOptions.value.shuffleSeed ?? 0,
}));

// 从报告或题池快照解析当前可用的专项训练计划。
const resolvePracticePlanForPool = (
  pool: ReturnType<typeof resolvePoolForSession>,
  report: typeof reportSceneSummary.value,
) => report?.practicePlan || pool?.planSnapshot || null;

const practiceGroupPreview = computed(() => {
  const pool = selectedPracticePool.value;
  const plan = resolvePracticePlanForPool(pool, reportSceneSummary.value);
  if (!pool || pool.status !== "ready" || !plan) return null;

  const compileOptions = {
    ...practicePreviewCompileOptions.value,
    count: Math.max(
      1,
      practicePreviewCompileOptions.value.count ||
        pool.questions.length ||
        plan.questionCount ||
        1,
    ),
  };

  return buildPracticeQuestionGroup(plan, {
    reportSummary: reportSceneSummary.value,
    pool,
    compileOptions,
    sourceSessionId: reportSceneSummary.value?.sessionId || pool.sessionId,
  });
});

const practicePoolStatusLabel = computed(() =>
  getPracticePoolStatusLabel(selectedPracticePool.value),
);
const practiceIsPreparing = computed(
  () => selectedPracticePool.value?.status === "preparing",
);
const canStartPractice = computed(
  () =>
    selectedPracticePool.value?.status === "ready" &&
    Boolean(practiceGroupPreview.value?.group.items.length),
);

const practicePreviewItems = computed(
  () =>
    practiceGroupPreview.value?.group.items.map((item, index) => ({
      order: index + 1,
      questionId: item.questionId,
      title: item.title,
      focusArea: item.focusArea,
      matchReason:
        typeof item.matchReason === "string"
          ? item.matchReason
          : String(item.matchReason),
    })) || [],
);

const practicePreviewSignature = computed(() => {
  const compileOptions = practicePreviewCompileOptions.value;
  const itemSignature = practicePreviewItems.value
    .map((item) => `${item.order}:${item.questionId}`)
    .join("|");
  return `${compileOptions.count}:${compileOptions.orderMode}:${compileOptions.shuffleSeed}|${itemSignature}`;
});

const practicePoolQuestionTotal = computed(() =>
  selectedPracticePool.value?.status === "ready"
    ? selectedPracticePool.value.questions.length
    : 0,
);

const practicePoolPlanSnapshot = computed(() => {
  const pool = selectedPracticePool.value;
  if (!pool || pool.status !== "ready") return null;
  return pool.planSnapshot;
});

const practiceCompileCountMax = computed(() =>
  Math.max(1, practicePoolQuestionTotal.value),
);

const practiceGroupShortfallText = computed(() => {
  if (!practiceGroupPreview.value?.isShortfall) return "";
  return `题池不足，仅找到 ${practiceGroupPreview.value.actualCount} / ${practiceGroupPreview.value.requestedCount} 题。`;
});

// 将补练题数量限制在当前题池的有效范围内。
const clampPracticeCompileCount = (value: number) => {
  const max = practiceCompileCountMax.value;
  return Math.min(max, Math.max(1, value));
};

// 更新用户选择的补练题数量。
const handlePracticeCompileCountChange = (value: number) => {
  practiceCompileOptions.value = {
    ...practiceCompileOptions.value,
    count: clampPracticeCompileCount(value),
  };
};

watch(practiceCompileCountMax, (max) => {
  // 题池生成中 total 为 0，勿把用户刚选的出题数压回 1
  if (practicePoolQuestionTotal.value === 0) return;
  if (practiceCompileOptions.value.count > max) {
    practiceCompileOptions.value = {
      ...practiceCompileOptions.value,
      count: max,
    };
  }
});

// 按报告训练计划生成专项补练题并同步编题选项。
const handlePreparePracticeQuestions = async (plan: PersistedPracticePlan) => {
  const report = reportSceneSummary.value;
  if (!report?.sessionId) {
    window.$ModalMessage?.warning?.("请先完成一轮模拟面试并生成报告", {
      duration: 3200,
    });
    return;
  }

  const generateCount = Math.max(
    1,
    plan.questionCount || practiceCompileOptions.value.count,
  );
  practiceCompileOptions.value = {
    ...practiceCompileOptions.value,
    count: generateCount,
  };
  const result = await preparePracticeQuestions(
    report,
    plan,
    generateCount,
    selectedModelId.value || undefined,
  );
  if (!result.ok) {
    window.$ModalMessage?.warning?.(result.message, {
      duration: 3200,
    });
    return;
  }

  const poolSize = result.pool.questions.length;
  if (!poolSize) return;

  if (result.isShortfall) {
    window.$ModalMessage?.warning?.(
      `题池不足，仅生成 ${result.actualCount} / ${result.requestedCount} 题`,
      {
        duration: 3200,
      },
    );
  }

  practiceCompileOptions.value = {
    ...practiceCompileOptions.value,
    count: clampPracticeCompileCount(
      practiceCompileOptions.value.count > poolSize
        ? poolSize
        : practiceCompileOptions.value.count,
    ),
    orderMode: "random",
    shuffleSeed: Date.now(),
  };
  if (result.isShortfall) {
    window.$ModalMessage?.info?.(
      `已生成 ${result.pool.questions.length} 题，少于请求的 ${practiceCompileOptions.value.count} 题`,
      {
        duration: 3200,
      },
    );
  }
};

const overviewPracticeRouteNote = computed(() => {
  const plan = reportSceneSummary.value?.practicePlan;
  if (!plan?.weaknessTag) {
    return "完成一轮模拟面试并生成报告后，专项训练会按弱项自动推荐题目。";
  }
  return `最近一轮已识别弱项「${plan.weaknessTag}」，专项训练会按报告配置从题库中自动选题。`;
});

const isFinishingMockReport = ref(false);
const reportGenerationSuccessVisible = ref(false);

const {
  finishAndOpenReport,
  flowMode,
  openLatestHistory,
  restartLastMockRound,
  startMockRound,
  clearAllMockHistory,
} = useMockInterviewFlow({
  activeSessionId: currentSessionId,
  currentContext: currentWorkbenchContext,
  currentMockSessionConfig,
  currentPracticePlan,
  currentTopic: activeTopic,
  currentMode,
  exitHistoryPreview,
  finalizeFinishedMockSession,
  finishMockRound: finishMockSession,
  hasMockSetup,
  hasRestorableHistory: hasRestorableHistoryPreview,
  openLatestHistoryPreview,
  previewSessionId: historyPreviewSessionId,
  saveWorkbenchContext,
  clearAllMockHistoryState: clearMockHistory,
});

// 完成模拟面试、生成报告并切换到报告场景。
const handleMockFinish = async () => {
  if (isFinishingMockReport.value) return;
  isFinishingMockReport.value = true;
  try {
    const result = await finishAndOpenReport();
    if (!result) return;
    await loadRemoteReportSummaries();
    await replaceReportSceneQuery(result.sessionId);
    reportGenerationSuccessVisible.value = true;
    await openSceneById("report");
  } finally {
    isFinishingMockReport.value = false;
  }
};

const sceneIndexById = scenes.reduce<Record<string, number>>(
  (map, scene, index) => {
    map[scene.id] = index;
    return map;
  },
  {},
);

// 根据场景标识查询其轨道索引。
const findSceneIndexById = (id: string) => sceneIndexById[id] ?? -1;

const transitionMs = 840;
const centerSlot = 2;
const orbitMotionTransition = `transform ${transitionMs}ms cubic-bezier(0.2, 0.9, 0.24, 1.02), opacity 0.3s ease`;

const orbitSlots = ref<OrbitSlot[]>([
  {
    left: 20.4,
    top: 53.8,
    visible: true,
  },
  {
    left: 36.8,
    top: 69.2,
    visible: true,
  },
  {
    left: 50.0,
    top: 74.1,
    visible: true,
  },
  {
    left: 64.9,
    top: 70.0,
    visible: true,
  },
  {
    left: 81.2,
    top: 56.1,
    visible: true,
  },
]);
const offscreenOrbitLeft = {
  left: -18,
  top: 47,
};
const offscreenOrbitRight = {
  left: 118,
  top: 48,
};

const pageRef = ref<HTMLElement | null>(null);
const contentSectionRef = ref<HTMLElement | null>(null);
const contentPanelRef = ref<HTMLElement | null>(null);
const contentLeadRef = ref<HTMLElement | null>(null);
const visualStageRef = ref<InstanceType<typeof SpaceVisualStage> | null>(null);
const headerRef = ref<HTMLElement | null>(null);
const pageViewportWidth = ref(0);
const pageViewportHeight = ref(0);
const isReportPreviewVisible = ref(false);
const isScrollCapsuleVisible = ref(true);
const scrollCapsuleHideLock = ref(false);
const forceScrollCapsuleVisible = ref(false);
/** 入场 animation 结束后置 true，避免 forwards 占用 opacity/transform 导致滚动渐隐失效 */
const isScrollCapsuleRevealSettled = ref(!isWelcomeEntranceInitial);
const mockSceneResetVersion = ref(0);

let scrollCapsuleRevealTimer: ReturnType<typeof setTimeout> | null = null;
let scrollCapsuleRevealSettleTimer: ReturnType<typeof setTimeout> | null = null;

// 清除滚动提示胶囊入场动画的稳定计时器。
const clearScrollCapsuleRevealSettleTimer = () => {
  if (!scrollCapsuleRevealSettleTimer) return;
  window.clearTimeout(scrollCapsuleRevealSettleTimer);
  scrollCapsuleRevealSettleTimer = null;
};

// 延迟标记入场动画结束，恢复滚动渐隐状态控制。
const scheduleScrollCapsuleRevealSettle = () => {
  clearScrollCapsuleRevealSettleTimer();
  isScrollCapsuleRevealSettled.value = false;
  scrollCapsuleRevealSettleTimer = window.setTimeout(() => {
    isScrollCapsuleRevealSettled.value = true;
    scrollCapsuleRevealSettleTimer = null;
  }, 900);
};

watch(
  isCosmosContentRevealed,
  (revealed) => {
    if (!revealed) {
      clearScrollCapsuleRevealSettleTimer();
      isScrollCapsuleRevealSettled.value = false;
      return;
    }
    if (isScrollCapsuleRevealSettled.value) return;
    scheduleScrollCapsuleRevealSettle();
  },
  {
    immediate: true,
  },
);

/** 宇宙页首屏顶栏（未滚动）标准样式，登录门控与之保持一致 */
const cosmosRestingHeaderStyle = {
  opacity: "1",
  transform: "translateY(0)",
  pointerEvents: "auto",
  backdropFilter: "blur(14px)",
  WebkitBackdropFilter: "blur(14px)",
  "--header-mask-opacity": "1",
  "--header-border-opacity": "0.08",
  "--header-bg-opacity": "0.92",
} as CSSProperties;

const sceneShellStyle = computed<CSSProperties>(
  () =>
    ({
      "--scene-line": activeScene.value.theme.line,
      "--scene-primary": activeScene.value.theme.primary,
      "--scene-secondary": activeScene.value.theme.secondary,
      "--scene-dot": activeScene.value.theme.dot,
      "--scene-dot-active": activeScene.value.theme.activeDot,
      "--page-viewport-width":
        pageViewportWidth.value > 0 ? `${pageViewportWidth.value}px` : "100vw",
      "--page-viewport-height":
        pageViewportHeight.value > 0
          ? `${pageViewportHeight.value}px`
          : "100vh",
    }) as CSSProperties,
);

const headerStyle = computed<CSSProperties>(() => {
  const fade = headerFade.value;

  // 登录门控 + 宇宙首屏：统一使用宇宙页静止顶栏样式
  if (!isCosmosChromeReady.value || fade < 0.02) {
    return cosmosRestingHeaderStyle;
  }

  return {
    opacity: "0",
    transform: "translateY(0)",
    pointerEvents: "none",
    backdropFilter: "blur(14px)",
    WebkitBackdropFilter: "blur(14px)",
    "--header-mask-opacity": "0",
    "--header-border-opacity": "0",
    "--header-bg-opacity": "0",
  } as CSSProperties;
});

// 将视觉层同步请求转发给舞台组件。
const syncVisualLayers = (immediate = false) => {
  visualStageRef.value?.syncVisualLayers(immediate);
};

// 读取页面容器或窗口尺寸供视觉舞台布局使用。
const syncPageViewportSize = () => {
  const pageElement = pageRef.value;
  pageViewportWidth.value = pageElement?.clientWidth || window.innerWidth || 0;
  pageViewportHeight.value =
    pageElement?.clientHeight || window.innerHeight || 0;
};

let sceneLayoutRefreshFrame: number | null = null;
let scrollCapsuleVisibilityFrame: number | null = null;
let scrollCapsuleTriggerTop = 140;
let scrollCapsuleReleaseTop = 0;

// 取消尚未执行的场景布局刷新帧。
const cancelSceneLayoutRefresh = () => {
  if (sceneLayoutRefreshFrame === null) return;
  window.cancelAnimationFrame(sceneLayoutRefreshFrame);
  sceneLayoutRefreshFrame = null;
};

// 取消尚未执行的滚动提示可见性刷新帧。
const cancelScrollCapsuleVisibilityUpdate = () => {
  if (scrollCapsuleVisibilityFrame === null) return;
  window.cancelAnimationFrame(scrollCapsuleVisibilityFrame);
  scrollCapsuleVisibilityFrame = null;
};

// 合并到后续动画帧刷新滚动指标、顶栏和提示胶囊。
const scheduleSceneLayoutRefresh = () => {
  cancelSceneLayoutRefresh();
  sceneLayoutRefreshFrame = window.requestAnimationFrame(() => {
    sceneLayoutRefreshFrame = window.requestAnimationFrame(() => {
      sceneLayoutRefreshFrame = null;
      refreshScrollMetrics();
      updateHeaderFade();
      updateScrollCapsuleVisibility(true);
    });
  });
};

/** 星球层默认 opacity 为 0，必须在 SpaceVisualStage 挂载后同步一次 */
// 舞台挂载后初始化视口、滚动指标和视觉层状态。
const bootstrapVisualStage = () => {
  requestAnimationFrame(() => {
    syncPageViewportSize();
    refreshScrollMetrics();
    syncVisualLayers(true);
    updateScrollCapsuleVisibility(true);
  });
};

// 等待视图更新完成后再初始化视觉舞台。
const scheduleVisualStageBootstrap = async () => {
  await nextTick();
  await nextTick();
  bootstrapVisualStage();
};

watch(visualStageRef, (stage) => {
  if (stage && !isCosmosEntrancePending.value) {
    void scheduleVisualStageBootstrap();
  }
});

watch(
  isPlanetTexturesReady,
  (ready) => {
    if (!ready || isCosmosEntrancePending.value) return;
    void scheduleVisualStageBootstrap();
  },
  {
    immediate: true,
  },
);

// 统一清理轨道、滚动和提示胶囊过渡计时器。
const clearTransitionTimers = () => {
  clearScrollTimers();
  clearOrbitTimers();
  if (scrollCapsuleRevealTimer) {
    window.clearTimeout(scrollCapsuleRevealTimer);
    scrollCapsuleRevealTimer = null;
  }
  clearScrollCapsuleRevealSettleTimer();
};

let orbitScrollToSceneContent: (
  delay?: number,
  duration?: number,
) => void = () => {};

const {
  activeScene,
  activeSceneIndexBySlot,
  autoplay,
  autoplayPausedByContent,
  clearOrbitTimers,
  copyScene,
  displayScene,
  goToNext,
  goToPrev,
  handleOrbitStopClick,
  isCopyVisible,
  isFastOrbitTransition,
  isOrbitPlayBursting,
  lastOrbitDirection,
  orbitClass,
  orbitGhosts,
  orbitProgress,
  orbitStopStyle,
  orderedSceneIndexes,
  pauseAutoplay,
  pauseAutoplayFromContent,
  prepareAutoplay,
  requestSceneChange,
  resumeAutoplay,
  snapToScene,
  startAutoplay,
} = useMockInterviewSpaceOrbit({
  scenes,
  initialActiveIndex: initialSceneIndex >= 0 ? initialSceneIndex : 0,
  centerSlot,
  transitionMs,
  orbitSlots,
  offscreenOrbitLeft,
  offscreenOrbitRight,
  orbitMotionTransition,
  scrollToSceneContent: (...args) => orbitScrollToSceneContent(...args),
  beforeSceneChange: (nextIndex) => {
    const nextScene = scenes[nextIndex];
    overviewAnalyticsSuspended.value = nextScene?.id !== "overview";
  },
});

const {
  headerFade,
  isAutoScrolling,
  isUserScrolling,
  clearScrollTimers,
  handleWheelDuringAutoScroll,
  hasReturnedToOrbitZone,
  refreshScrollMetrics,
  scrollToContentPreview,
  scrollToSceneContent,
  updateHeaderFade,
} = useMockInterviewSpaceScroll({
  pageRef,
  headerRef,
  contentSectionRef,
  contentPanelRef,
  contentLeadRef,
  pauseAutoplay,
  pauseAutoplayFromContent,
});

const isOrbitPlayReady = computed(
  () =>
    !autoplay.value &&
    (!autoplayPausedByContent.value || hasReturnedToOrbitZone()),
);

orbitScrollToSceneContent = (...args) => scrollToSceneContent(...args);

// 根据当前状态暂停或恢复星球轨道自动播放。
const handleOrbitAutoplayToggle = () => {
  if (autoplay.value) {
    pauseAutoplay();
    return;
  }

  resumeAutoplay();
};

// 接收场景头部元素并保存其模板引用。
const resolveHeaderElement = (element: HTMLElement | null) => {
  headerRef.value = element;
};

// 接收内容区元素并保存其模板引用。
const resolveContentSectionElement = (element: HTMLElement | null) => {
  contentSectionRef.value = element;
};

// 接收内容面板元素并保存其模板引用。
const resolveContentPanelElement = (element: HTMLElement | null) => {
  contentPanelRef.value = element;
};

// 接收内容引导元素并保存其模板引用。
const resolveContentLeadElement = (element: HTMLElement | null) => {
  contentLeadRef.value = element;
};

// 强制显示滚动提示胶囊，并在指定时长后恢复自动控制。
const revealScrollCapsule = (duration = 3000) => {
  if (scrollCapsuleRevealTimer) {
    window.clearTimeout(scrollCapsuleRevealTimer);
    scrollCapsuleRevealTimer = null;
  }

  forceScrollCapsuleVisible.value = true;
  scrollCapsuleHideLock.value = false;
  isScrollCapsuleVisible.value = true;

  scrollCapsuleRevealTimer = window.setTimeout(() => {
    forceScrollCapsuleVisible.value = false;
    scrollCapsuleRevealTimer = null;
    updateScrollCapsuleVisibility(true);
  }, duration);
};

// 取消强制显示计时并交还滚动逻辑控制可见性。
const releaseScrollCapsuleReveal = () => {
  if (scrollCapsuleRevealTimer) {
    window.clearTimeout(scrollCapsuleRevealTimer);
    scrollCapsuleRevealTimer = null;
  }

  forceScrollCapsuleVisible.value = false;
};

// 将当前主题、模式和场景来源写入工作台上下文。
const persistSceneContext = (sceneId: string) => {
  const context = loadWorkbenchContext();
  const sourcePage = sourcePageBySceneId[sceneId];
  if (!sourcePage) return;

  saveWorkbenchContext({
    activeTopic: activeTopic.value,
    activeDocumentId: context?.activeDocumentId || "",
    currentMode: currentMode.value,
    sourcePage,
    practicePlan: context?.practicePlan || null,
    mockEntryMode: context?.mockEntryMode || "direct",
    mockSessionConfig: context?.mockSessionConfig || null,
    autoEnterFullscreen: context?.autoEnterFullscreen || false,
  });
};

// 消费一次性全屏进入标记并清除该标记。
const consumeMockAutoEnterFullscreen = () => {
  const context = loadWorkbenchContext();
  if (!context?.autoEnterFullscreen) return;
  saveWorkbenchContext({
    activeTopic: context.activeTopic,
    activeDocumentId: context.activeDocumentId,
    selectedModelId: context.selectedModelId,
    currentMode: context.currentMode,
    sourcePage: context.sourcePage,
    practicePlan: context.practicePlan || null,
    practiceQuestionGroup: context.practiceQuestionGroup || null,
    mockEntryMode: context.mockEntryMode,
    mockSessionConfig: context.mockSessionConfig || null,
    autoEnterFullscreen: false,
  });
};

// 构造直接开始模拟面试所需的会话配置。
const buildDirectMockSessionConfig = (
  feedbackStyle: PersistedInterviewFeedbackStyle = currentFeedbackStyle.value,
): PersistedMockSessionConfig => ({
  entryMode: "direct",
  activeDocumentId: currentTrainingDocument.value?.id || "",
  feedbackStyle,
});

// 根据专项训练计划构造模拟面试会话配置。
const buildPracticeMockSessionConfig = (
  plan: PersistedPracticePlan,
  feedbackStyle: PersistedInterviewFeedbackStyle = currentFeedbackStyle.value,
): PersistedMockSessionConfig => ({
  entryMode: "practice",
  activeDocumentId: currentTrainingDocument.value?.id || "",
  feedbackStyle,
  zone: plan.zone,
  questionType: plan.questionType,
  questionCount: plan.questionCount,
  difficulty: plan.difficulty,
});

// 根据资料题组信息构造模拟面试会话配置。
const buildMaterialMockSessionConfig = (
  activeDocumentId: string,
  questionCount: number,
  feedbackStyle: PersistedInterviewFeedbackStyle = currentFeedbackStyle.value,
): PersistedMockSessionConfig => ({
  entryMode: "material",
  activeDocumentId,
  feedbackStyle,
  questionCount,
});

// 解析初始场景，路由参数无效时回到总览场景。
const resolveInitialSceneId = () => {
  const routeSceneId = resolveSceneIdFromRouteQuery();
  if (routeSceneId) {
    return routeSceneId;
  }
  return "overview";
};

// 更新场景路由参数并清除其他场景不适用的参数。
const replaceSceneQuery = async (sceneId: string) => {
  if (!validSceneIds.has(sceneId)) return;

  if (sceneId !== "report") {
    reportGenerationSuccessVisible.value = false;
  }

  const nextQuery = {
    ...route.query,
    scene: sceneId,
  } as Record<string, unknown>;

  if (sceneId !== "report") {
    delete nextQuery.reportSessionId;
  }
  if (sceneId !== "mock") {
    delete nextQuery.mockSessionId;
    delete nextQuery.threadId;
  }

  if (
    resolveSceneIdFromRouteQuery() === sceneId &&
    resolveReportSessionIdFromRouteQuery() ===
      normalizeRouteSessionIdQuery(nextQuery.reportSessionId) &&
    resolveMockSessionIdFromRouteQuery() ===
      normalizeRouteSessionIdQuery(nextQuery.mockSessionId) &&
    resolveThreadIdFromRouteQuery() ===
      normalizeRouteSessionIdQuery(nextQuery.threadId)
  )
    return;

  await router.replace({
    path: route.path,
    query: nextQuery,
  });
};

// 将路由切换到指定会话的报告场景。
const replaceReportSceneQuery = async (sessionId: string) => {
  const normalizedSessionId = sessionId.trim();
  if (!normalizedSessionId) {
    await replaceSceneQuery("report");
    return;
  }
  if (
    resolveSceneIdFromRouteQuery() === "report" &&
    resolveReportSessionIdFromRouteQuery() === normalizedSessionId
  )
    return;

  await router.replace({
    path: route.path,
    query: {
      ...route.query,
      scene: "report",
      reportSessionId: normalizedSessionId,
    },
  });
};

// 将路由切换到指定会话和线程的模拟面试场景。
const replaceMockSceneQuery = async (sessionId?: string, threadId?: string) => {
  const normalizedSessionId = sessionId?.trim() || "";
  const normalizedThreadId = threadId?.trim() || "";
  if (
    resolveSceneIdFromRouteQuery() === "mock" &&
    resolveMockSessionIdFromRouteQuery() === normalizedSessionId &&
    resolveThreadIdFromRouteQuery() === normalizedThreadId
  )
    return;

  const nextQuery = {
    ...route.query,
    scene: "mock",
  } as Record<string, unknown>;

  if (normalizedSessionId) {
    nextQuery.mockSessionId = normalizedSessionId;
  } else {
    delete nextQuery.mockSessionId;
  }
  if (normalizedSessionId && normalizedThreadId) {
    nextQuery.threadId = normalizedThreadId;
  } else {
    delete nextQuery.threadId;
  }

  await router.replace({
    path: route.path,
    query: nextQuery,
  });
};

// 统一处理场景切换、上下文保存和轨道定位。
const openSceneById = async (
  sceneId: string,
  options?: {
    pauseAutoplay?: boolean;
    scrollToContent?: boolean;
    revealScrollCapsule?: boolean;
  },
) => {
  const sceneIndex = findSceneIndexById(sceneId);
  if (sceneIndex < 0) return;

  if (sceneId === "mock" && flowMode.value === "report") {
    finalizeFinishedMockSession();
    mockSceneResetVersion.value += 1;
  }
  if (sceneId !== "mock") {
    exitHistoryPreview();
  }

  if (options?.revealScrollCapsule) {
    revealScrollCapsule();
  }

  persistSceneContext(sceneId);
  await replaceSceneQuery(sceneId);
  requestSceneChange(sceneIndex, {
    pauseAutoplay: options?.pauseAutoplay ?? true,
    scrollToContent: options?.scrollToContent ?? false,
  });
  if (options?.pauseAutoplay === false) {
    prepareAutoplay(false);
  }
};

// 从内容区入口异步打开指定场景。
const openSceneContent = (sceneId: string) => {
  void openSceneById(sceneId);
};

// 将宇宙页恢复到总览首屏并重置滚动和自动播放。
const resetCosmosToOverviewHome = (options?: {
  startAutoplay?: boolean;
  instant?: boolean;
}) => {
  const overviewIndex = findSceneIndexById("overview");
  if (overviewIndex < 0) return;

  persistSceneContext("overview");
  void replaceSceneQuery("overview");
  if (options?.instant) {
    snapToScene(overviewIndex);
  } else {
    requestSceneChange(overviewIndex, {
      pauseAutoplay: false,
      scrollToContent: false,
    });
  }

  nextTick(() => {
    if (pageRef.value) {
      pageRef.value.scrollTop = 0;
    }
    refreshScrollMetrics();
    updateHeaderFade();
    releaseScrollCapsuleReveal();
    scrollCapsuleHideLock.value = false;
    isScrollCapsuleVisible.value = true;
    updateScrollCapsuleVisibility(true);
    if (options?.startAutoplay !== false) {
      startAutoplay();
    }
  });
};

// 消费欢迎入口参数并按顺序播放首屏入场流程。
const runWelcomeEntranceIfNeeded = async () => {
  if (route.query.welcome !== "1") {
    isCosmosContentRevealed.value = true;
    return;
  }

  isCosmosEntrancePending.value = true;
  resetCosmosToOverviewHome({
    startAutoplay: false,
    instant: true,
  });

  const restQuery = {
    ...route.query,
  };
  delete restQuery.welcome;
  await router.replace({
    path: route.path,
    query: restQuery,
  });

  void ensurePlanetTexturesReady();
  await nextTick();
  syncVisualLayers(true);
  isCosmosContentRevealed.value = true;
  isScrollCapsuleRevealSettled.value = true;
  refreshScrollMetrics();
  updateHeaderFade();
  releaseScrollCapsuleReveal();
  scrollCapsuleHideLock.value = false;
  isScrollCapsuleVisible.value = true;
  updateScrollCapsuleVisibility(true);
  isCosmosEntrancePending.value = false;
  startAutoplay();
};

// 将资料题组出题数量限制在有效题目范围内。
const clampMaterialCompileCount = (value: number) => {
  const max = materialCompileCountMax.value;
  return Math.max(1, Math.min(max, value || 1));
};

// 更新资料题组的目标出题数量。
const handleMaterialCompileCountChange = (value: number) => {
  materialCompileOptions.value = {
    ...materialCompileOptions.value,
    count: clampMaterialCompileCount(value),
  };
};

// 更新资料题组排序方式并重置随机排序种子。
const handleMaterialOrderModeChange = (orderMode: "chapter" | "random") => {
  materialCompileOptions.value = {
    ...materialCompileOptions.value,
    orderMode,
    shuffleSeed: orderMode === "random" ? Date.now() : 0,
  };
};

// 更新资料题组主题筛选并校正当前出题数量。
const handleMaterialTopicFilterChange = (value: PersistedTopicKey | "all") => {
  materialTopicFilter.value = value;
  materialCompileOptions.value = {
    ...materialCompileOptions.value,
    topicFilter: value === "all" ? undefined : [value],
  };
  if (materialPoolQuestionTotal.value === 0) return;
  if (materialCompileOptions.value.count > materialCompileCountMax.value) {
    materialCompileOptions.value = {
      ...materialCompileOptions.value,
      count: materialCompileCountMax.value,
    };
  }
};

watch(selectedDocumentId, () => {
  materialTopicFilter.value = "all";
});

watch(materialCompileCountMax, (max) => {
  // 题池生成中 total 为 0，勿把用户刚选的出题数压回 1
  if (materialPoolQuestionTotal.value === 0) return;
  if (materialCompileOptions.value.count > max) {
    materialCompileOptions.value = {
      ...materialCompileOptions.value,
      count: max,
    };
  }
});

// 删除资料并刷新关联题池版本。
const handleDeleteLibraryDocument = (documentId: string) => {
  removeLibraryDocument(documentId);
  touchMaterialPoolVersion();
};

// 将资料分类编辑事件转交给资料状态管理逻辑。
const handleUpdateLibraryDocumentCategories = (payload: {
  documentId: string;
  name: string;
  tags: string[];
}) => {
  updateLibraryDocumentCategories(payload.documentId, {
    name: payload.name,
    tags: payload.tags,
  });
};

// 为当前资料生成题目并同步题组预览选项。
const handlePrepareMaterialQuestions = async () => {
  const document = currentTrainingDocument.value;
  if (!document) {
    window.$ModalMessage?.warning?.("请先选择一份资料", {
      duration: 2600,
    });
    return;
  }

  const result = await prepareMaterialQuestions(document.id, {
    count: materialCompileOptions.value.count,
    orderMode:
      materialCompileOptions.value.orderMode === "random"
        ? "random"
        : "chapter",
    modelId: selectedModelId.value || undefined,
  });
  if (!result.ok) {
    window.$ModalMessage?.warning?.(result.message, {
      duration: 3200,
    });
    return;
  }

  const poolSize =
    materialFilteredQuestionTotal.value || result.pool.questions.length;
  if (!poolSize) return;

  materialCompileOptions.value = {
    ...materialCompileOptions.value,
    topicFilter: resolveMaterialTopicFilter(),
    count: clampMaterialCompileCount(
      materialCompileOptions.value.count > poolSize
        ? poolSize
        : materialCompileOptions.value.count,
    ),
  };
  if (materialCompileOptions.value.orderMode === "random") {
    materialCompileOptions.value = {
      ...materialCompileOptions.value,
      shuffleSeed: Date.now(),
    };
  }

  const roundCount = materialCompileOptions.value.count;
  window.$ModalMessage?.success?.(`练习题生成成功，本轮 ${roundCount} 题`, {
    duration: 2200,
    closable: false,
  });
};

// 从资料题组创建模拟面试会话并进入面试场景。
const handleStartMaterialMockFromLibrary = () => {
  const document = currentTrainingDocument.value;
  const pool = selectedMaterialPool.value;
  if (!document) {
    window.$ModalMessage?.warning?.("请先选择一份资料", {
      duration: 2600,
    });
    return;
  }
  if (!pool || pool.status !== "ready") {
    window.$ModalMessage?.warning?.("请先生成练习题", {
      duration: 2600,
    });
    return;
  }

  const buildResult = buildMaterialQuestionGroup(
    pool,
    materialPreviewCompileOptions.value,
    document.name,
  );
  if (!buildResult.group.items.length) {
    window.$ModalMessage?.warning?.("当前筛选条件下没有可用题目", {
      duration: 3200,
    });
    return;
  }

  const practiceQuestionGroup = {
    ...buildResult.group,
    status: "in_progress" as const,
  };
  const activeDocumentId = document.id;
  const activeTopicKey =
    materialTopicFilter.value !== "all"
      ? materialTopicFilter.value
      : document.topicKeys[0] || activeTopic.value;

  startMockRound({
    activeDocumentId,
    activeTopic: activeTopicKey,
    currentMode: "standard",
    mockEntryMode: "material",
    practicePlan: null,
    mockSessionConfig: buildMaterialMockSessionConfig(
      activeDocumentId,
      buildResult.actualCount,
    ),
    sourcePage: "mock-interview-space",
  });
  saveWorkbenchContext({
    activeTopic: activeTopicKey,
    activeDocumentId,
    currentMode: "standard",
    sourcePage: "mock-interview-space",
    practicePlan: null,
    practiceQuestionGroup,
    mockEntryMode: "material",
    mockSessionConfig: buildMaterialMockSessionConfig(
      activeDocumentId,
      buildResult.actualCount,
    ),
    autoEnterFullscreen: true,
  });
  void openSceneById("mock");

  if (buildResult.isShortfall) {
    window.$ModalMessage?.info?.(
      `题库不足，本轮将练 ${buildResult.actualCount} / ${buildResult.requestedCount} 题。`,
      {
        duration: 3200,
      },
    );
  }
};

// 使用当前资料上下文直接创建并打开模拟面试。
const openMockSceneFromLibrary = () => {
  const activeDocumentId =
    currentTrainingDocument.value?.id ||
    currentWorkbenchContext.value?.activeDocumentId ||
    "";
  startMockRound({
    activeDocumentId,
    activeTopic: activeTopic.value,
    currentMode: currentMode.value,
    mockEntryMode: "direct",
    practicePlan: null,
    mockSessionConfig: buildDirectMockSessionConfig(),
    sourcePage: "mock-interview-space",
  });
  void openSceneById("mock");
};

// 将总览主操作导航到资料库场景。
const handleOverviewPrimaryAction = () => {
  openSceneContent("library");
};

// 将总览次操作导航到资料库场景。
const handleOverviewSecondaryAction = () => {
  openSceneContent("library");
};

// 将总览报告入口导航到报告场景。
const handleOverviewReportAction = () => {
  openSceneContent("report");
};

// 从报告恢复或创建一轮模拟面试并打开面试场景。
const handleReportContinueMock = () => {
  if (!restartLastMockRound()) {
    const latestSession = latestCompletedSession.value;
    const summaryPlan = reportSceneSummary.value?.practicePlan || null;
    const restoredDocumentId =
      reportSceneSummary.value?.sourceDocumentId ||
      latestSession?.sourceDocumentId ||
      currentContextDocument.value?.id ||
      currentWorkbenchContext.value?.activeDocumentId ||
      "";
    startMockRound({
      activeDocumentId: restoredDocumentId,
      activeTopic: latestSession?.topic || activeTopic.value,
      currentMode: latestSession?.mode || currentMode.value,
      mockEntryMode: summaryPlan ? "practice" : "direct",
      practicePlan: summaryPlan,
      mockSessionConfig: summaryPlan
        ? {
            ...buildPracticeMockSessionConfig(summaryPlan),
            activeDocumentId: restoredDocumentId,
          }
        : {
            entryMode: "direct",
            activeDocumentId: restoredDocumentId,
            feedbackStyle: currentFeedbackStyle.value,
          },
      sourcePage: "mock-interview-space",
    });
  }
  void openSceneById("mock");
};

const practiceTopicByZone: Record<
  PersistedPracticePlan["zone"],
  keyof typeof topicLabelMap
> = {
  vue: "vue3",
  javascript: "browser",
  typescript: "typescript",
  engineering: "engineering",
  performance: "performance",
};

// 基于有效补练题池创建专项训练会话并进入面试。
const handlePracticeStart = (plan: PersistedPracticePlan) => {
  const pool = selectedPracticePool.value;
  if (!pool || pool.status !== "ready") {
    window.$ModalMessage?.warning?.("请先生成补练题", {
      duration: 2600,
    });
    return;
  }

  const effectivePlan =
    resolvePracticePlanForPool(pool, reportSceneSummary.value) || plan;
  const buildResult = buildPracticeQuestionGroup(effectivePlan, {
    reportSummary: reportSceneSummary.value,
    pool,
    compileOptions: practiceCompileOptions.value,
    sourceSessionId: reportSceneSummary.value?.sessionId,
  });
  if (!buildResult.group.items.length) {
    window.$ModalMessage?.warning?.("当前题池没有可用题目", {
      duration: 3200,
    });
    return;
  }
  const practiceQuestionGroup = {
    ...buildResult.group,
    status: "in_progress" as const,
  };

  startMockRound({
    activeDocumentId:
      currentTrainingDocument.value?.id ||
      currentWorkbenchContext.value?.activeDocumentId ||
      "",
    activeTopic: practiceTopicByZone[effectivePlan.zone] || activeTopic.value,
    currentMode: "standard",
    mockEntryMode: "practice",
    practicePlan: effectivePlan,
    mockSessionConfig: buildPracticeMockSessionConfig(effectivePlan),
    sourcePage: "mock-interview-space",
  });
  saveWorkbenchContext({
    activeTopic: practiceTopicByZone[effectivePlan.zone] || activeTopic.value,
    activeDocumentId:
      currentTrainingDocument.value?.id ||
      currentWorkbenchContext.value?.activeDocumentId ||
      "",
    currentMode: "standard",
    sourcePage: "mock-interview-space",
    practicePlan: effectivePlan,
    practiceQuestionGroup,
    mockEntryMode: "practice",
    mockSessionConfig: buildPracticeMockSessionConfig(effectivePlan),
    autoEnterFullscreen: true,
  });
  void openSceneById("mock");
};

// 从报告继续专项训练，必要时引导到题目生成流程。
const handleReportContinuePractice = () => {
  const sessionId = reportSceneSummary.value?.sessionId;
  const pool = sessionId
    ? resolvePoolForSession(sessionId, reportSceneSummary.value)
    : null;
  const summaryPlan = resolvePracticePlanForPool(
    pool,
    reportSceneSummary.value,
  );

  if (summaryPlan && pool?.status === "ready" && pool.questions.length) {
    handlePracticeStart(summaryPlan);
    return;
  }

  openSceneContent("feedback");
  if (summaryPlan) {
    window.$ModalMessage?.info?.("请先在专项训练页点击「生成补练题」", {
      duration: 3200,
    });
  }
};

// 从报告场景返回资料库。
const handleReportBackToLibrary = () => {
  openSceneContent("library");
};

// 根据最新会话或报告记录打开对应报告。
const handleReportOpenLatest = () => {
  const latestSessionId =
    reportLatestHistory.value?.sessionId ||
    latestReportSummary.value?.sessionId ||
    "";
  if (!latestSessionId) {
    openSceneContent("report");
    return;
  }
  void replaceReportSceneQuery(latestSessionId);
};

// 从报告打开面试历史并在历史预览态时切换场景。
const handleReportOpenHistory = () => {
  handleMockOpenHistory();
  if (flowMode.value === "history_preview") {
    void openSceneById("mock");
  }
};

// 打开工作台报告预览弹窗。
const handleReportOpenWorkbenchReport = () => {
  isReportPreviewVisible.value = true;
};

// 停止当前面试反馈生成并追加系统提示。
const handleMockStop = () => {
  if (!isMockStreaming.value) return;
  stopMockStream();
  appendSystemMessage(
    "本次生成已停止。你可以补充回答后重新提交，或者直接结束本轮查看复盘。",
  );
};

// 将反馈风格选择更新到模拟面试状态。
const handleMockFeedbackStyleChange = (
  feedbackStyle: PersistedInterviewFeedbackStyle,
) => {
  updateFeedbackStyle(feedbackStyle);
};

// 关闭报告预览并继续专项训练流程。
const handleReportPreviewContinuePractice = () => {
  isReportPreviewVisible.value = false;
  handleReportContinuePractice();
};

// 关闭报告预览并继续模拟面试流程。
const handleReportPreviewContinueMock = () => {
  isReportPreviewVisible.value = false;
  handleReportContinueMock();
};

// 处理轨道场景选中并导航到对应场景。
const handleOrbitSceneSelect = (index: number) => {
  const nextScene = scenes[index];
  if (nextScene) {
    void openSceneById(nextScene.id, {
      pauseAutoplay: false,
      scrollToContent: false,
      revealScrollCapsule: true,
    });
    return;
  }
  revealScrollCapsule();
  handleOrbitStopClick(index);
};

// 收起滚动提示胶囊并滚动到内容预览区。
const handleScrollCapsuleClick = () => {
  releaseScrollCapsuleReveal();
  scrollCapsuleHideLock.value = true;
  isScrollCapsuleVisible.value = false;
  scrollToContentPreview();
};

// 窗口尺寸变化时同步视觉舞台和滚动布局。
const handleVisualResize = () => {
  syncPageViewportSize();
  refreshScrollMetrics();
  syncVisualLayers(true);
  updateScrollCapsuleVisibility(true);
};

// 根据内容面板位置更新滚动提示显示和恢复阈值。
const refreshScrollCapsuleMetrics = () => {
  const panel = contentPanelRef.value || contentSectionRef.value;
  if (!panel) {
    scrollCapsuleTriggerTop = 140;
    scrollCapsuleReleaseTop = 0;
    return;
  }

  scrollCapsuleTriggerTop = Math.max(140, panel.offsetTop - 180);
  scrollCapsuleReleaseTop = Math.max(0, scrollCapsuleTriggerTop - 140);
};

// 根据滚动位置、强制显示状态更新提示胶囊可见性。
const updateScrollCapsuleVisibility = (refreshMetrics = false) => {
  if (refreshMetrics) {
    refreshScrollCapsuleMetrics();
  }

  if (forceScrollCapsuleVisible.value) {
    isScrollCapsuleVisible.value = true;
    return;
  }

  const page = pageRef.value;
  if (!page) {
    isScrollCapsuleVisible.value = true;
    scrollCapsuleHideLock.value = false;
    return;
  }

  const scrollTop = page.scrollTop;

  if (!scrollCapsuleHideLock.value && scrollTop >= scrollCapsuleTriggerTop) {
    scrollCapsuleHideLock.value = true;
    isScrollCapsuleVisible.value = false;
    return;
  }

  if (scrollCapsuleHideLock.value && scrollTop <= scrollCapsuleReleaseTop) {
    scrollCapsuleHideLock.value = false;
    isScrollCapsuleVisible.value = true;
    return;
  }

  isScrollCapsuleVisible.value = !scrollCapsuleHideLock.value;
};

// 将提示胶囊可见性刷新合并到单个动画帧。
const scheduleScrollCapsuleVisibilityUpdate = () => {
  if (scrollCapsuleVisibilityFrame !== null) return;
  scrollCapsuleVisibilityFrame = window.requestAnimationFrame(() => {
    scrollCapsuleVisibilityFrame = null;
    updateScrollCapsuleVisibility();
  });
};

// 页面滚动时同步顶栏渐隐和提示胶囊状态。
const handlePageScroll = () => {
  updateHeaderFade();
  scheduleScrollCapsuleVisibilityUpdate();
};

watch(orderedSceneIndexes, async () => {
  await nextTick();
  syncPageViewportSize();
  refreshScrollMetrics();
  syncVisualLayers();
  updateScrollCapsuleVisibility(true);
});

watch(displayScene, async () => {
  await nextTick();
  syncPageViewportSize();
  scheduleSceneLayoutRefresh();
});

watch(
  () => route.query.scene,
  (sceneQuery) => {
    const nextSceneId = normalizeRouteSceneQuery(sceneQuery);
    if (!nextSceneId) return;
    if (nextSceneId === activeScene.value.id) return;
    if (nextSceneId === displayScene.value.id) return;

    requestSceneChange(findSceneIndexById(nextSceneId), {
      pauseAutoplay: true,
      scrollToContent: false,
    });
    persistSceneContext(nextSceneId);
  },
);

watch(
  () => route.query.reportSessionId,
  (sessionIdQuery) => {
    const nextSessionId = normalizeRouteSessionIdQuery(sessionIdQuery);
    if (!nextSessionId) return;
    if (resolveSceneIdFromRouteQuery() !== "report") return;
    persistSceneContext("report");
  },
);

watch(
  [
    historyPreviewSessionId,
    historyPreviewActiveThreadId,
    () => route.query.scene,
  ],
  ([sessionId, threadId, sceneQuery]) => {
    const nextSceneId = normalizeRouteSceneQuery(sceneQuery);
    if (nextSceneId !== "mock") return;

    const normalizedSessionId = sessionId.trim();
    const normalizedThreadId = threadId.trim();
    if (!normalizedSessionId) {
      if (
        resolveMockSessionIdFromRouteQuery() ||
        resolveThreadIdFromRouteQuery()
      ) {
        void replaceMockSceneQuery();
      }
      return;
    }

    if (
      resolveMockSessionIdFromRouteQuery() === normalizedSessionId &&
      resolveThreadIdFromRouteQuery() === normalizedThreadId
    )
      return;
    void replaceMockSceneQuery(normalizedSessionId, normalizedThreadId);
  },
  {
    immediate: true,
  },
);

onMounted(async () => {
  const isWelcomeEntrance = route.query.welcome === "1";
  void ensurePlanetTexturesReady();
  const context = loadWorkbenchContext();
  const restoredSceneId = resolveInitialSceneId();
  const restoredSceneIndex = findSceneIndexById(restoredSceneId);
  const shouldRestoreContentScene = restoredSceneId !== "overview";
  saveWorkbenchContext({
    activeTopic: activeTopic.value,
    activeDocumentId: context?.activeDocumentId || "",
    currentMode: currentMode.value,
    sourcePage:
      sourcePageBySceneId[restoredSceneId] || context?.sourcePage || "overview",
    practicePlan: context?.practicePlan || null,
    mockEntryMode: context?.mockEntryMode || "direct",
    mockSessionConfig: context?.mockSessionConfig || null,
    autoEnterFullscreen: context?.autoEnterFullscreen || false,
  });
  await replaceSceneQuery(restoredSceneId);

  requestSceneChange(restoredSceneIndex, {
    pauseAutoplay: shouldRestoreContentScene,
    scrollToContent: false,
  });

  nextTick(() => {
    if (pageRef.value) {
      pageRef.value.scrollTop = 0;
    }
    syncPageViewportSize();
    releaseScrollCapsuleReveal();
    scrollCapsuleHideLock.value = false;
    isScrollCapsuleVisible.value = true;
    if (!isWelcomeEntrance && isPlanetTexturesReady.value) {
      void scheduleVisualStageBootstrap();
    }
    updateScrollCapsuleVisibility(true);
  });
  if (!shouldRestoreContentScene && !isWelcomeEntrance) {
    startAutoplay();
  }
  updateHeaderFade();
  window.addEventListener("resize", handleVisualResize);
  pageRef.value?.addEventListener("scroll", handlePageScroll, {
    passive: true,
  });
  pageRef.value?.addEventListener("wheel", handleWheelDuringAutoScroll, {
    passive: false,
  });
  void loadRemoteReportSummaries();
  await runWelcomeEntranceIfNeeded();
});

onBeforeUnmount(() => {
  if (libraryListTransitionTimer) {
    window.clearTimeout(libraryListTransitionTimer);
    libraryListTransitionTimer = null;
  }
  cancelSceneLayoutRefresh();
  cancelScrollCapsuleVisibilityUpdate();
  clearTransitionTimers();
  window.removeEventListener("resize", handleVisualResize);
  visualStageRef.value?.clearVisualLayerTweens();
  pageRef.value?.removeEventListener("scroll", handlePageScroll);
  pageRef.value?.removeEventListener("wheel", handleWheelDuringAutoScroll);
});
</script>

<template>
  <div
    ref="pageRef"
    class="interview-space-showcase"
    :class="{
      'is-auto-scrolling': isAutoScrolling,
      'is-fast-orbit-transition': isFastOrbitTransition,
      'is-user-scrolling': isUserScrolling,
    }"
    :style="sceneShellStyle"
  >
    <SpaceGpuBackdrop
      :is-performance-mode="
        isUserScrolling || isFastOrbitTransition || isAutoScrolling
      "
      :scene-id="activeScene.id"
    />

    <input
      ref="refFileInput"
      type="file"
      accept=".md,.docx"
      multiple
      class="hidden"
      @change="handleLibraryFileChange"
    />
    <input
      ref="refFolderInput"
      type="file"
      accept=".md,.docx"
      multiple
      webkitdirectory
      class="hidden"
      @change="handleLibraryFileChange"
    />

    <SpaceHeader
      :header-style="headerStyle"
      :is-auto-scrolling="isAutoScrolling"
      :is-user-scrolling="isUserScrolling"
      :selected-model-id="selectedModelId"
      :selected-model-label="selectedModelDisplayName"
      :enabled-models="enabledModels"
      :is-loading-models="isLoadingEnabledModels"
      @resolve-element="resolveHeaderElement"
      @update-model-id="updateSelectedModelId"
    />

    <div class="showcase-body">
      <div
        class="cosmos-gate-root"
        :class="{
          'is-entrance-pending': isCosmosEntrancePending,
          'is-content-revealed': isCosmosContentRevealed,
          'is-scroll-capsule-reveal-settled': isScrollCapsuleRevealSettled,
        }"
      >
        <SpaceScrollCapsule
          :content-revealed="isCosmosContentRevealed"
          :is-user-scrolling="isUserScrolling"
          :reveal-settled="isScrollCapsuleRevealSettled"
          :shell-hidden="isCosmosEntrancePending && !isCosmosContentRevealed"
          :visible="isScrollCapsuleVisible"
          @scroll="handleScrollCapsuleClick"
        />

        <main class="hero-stage">
          <section class="copy-column">
            <Transition mode="out-in" name="scene-copy">
              <div
                v-if="isCopyVisible"
                :key="copyScene.id"
                class="copy-inner"
                :class="{ 'is-overview-copy': copyScene.id === 'overview' }"
              >
                <h1>{{ copyScene.title }}</h1>
                <p class="summary">{{ copyScene.summary }}</p>

                <ul class="bullet-list">
                  <li v-for="bullet in copyScene.bullets" :key="bullet">
                    {{ bullet }}
                  </li>
                </ul>
              </div>
            </Transition>
          </section>

          <SpaceVisualStage
            ref="visualStageRef"
            :active-scene-index-by-slot="activeSceneIndexBySlot"
            :center-slot="centerSlot"
            :last-orbit-direction="lastOrbitDirection"
            :ordered-scene-indexes="orderedSceneIndexes"
            :scenes="scenes"
            :transition-ms="transitionMs"
          />
        </main>

        <SpaceOrbitNav
          :autoplay="autoplay"
          :content-revealed="isCosmosContentRevealed"
          :hidden="isCosmosEntrancePending && !isCosmosContentRevealed"
          :is-fast-orbit-transition="isFastOrbitTransition"
          :is-orbit-play-bursting="isOrbitPlayBursting"
          :is-play-ready="isOrbitPlayReady"
          :orbit-class="orbitClass"
          :orbit-ghosts="orbitGhosts"
          :orbit-progress="orbitProgress"
          :orbit-stop-style="orbitStopStyle"
          :scenes="scenes"
          @next="goToNext"
          @prev="goToPrev"
          @select="handleOrbitSceneSelect"
          @toggle="handleOrbitAutoplayToggle"
        />

        <SpaceContentPanel
          :active-document="currentContextDocument"
          :active-interview-document-meta="activeInterviewDocumentMeta"
          :current-topic-label="currentTopicLabel"
          :display-scene="displayScene"
          :displayed-library-documents="displayedLibraryDocuments"
          :format-library-bytes="formatLibraryBytes"
          :import-feedback-text="importFeedbackText"
          :is-library-list-visible="isLibraryListVisible"
          :library-current-page="libraryCurrentPage"
          :library-filtered-count="filteredDocuments.length"
          :is-mock-current-submitted="isMockCurrentSubmitted"
          :is-mock-streaming="isMockStreaming"
          :library-active-filter="libraryActiveFilter"
          :library-derived-stats="librarySceneDerivedStats"
          :library-filter-tabs="libraryFilterTabs"
          :library-custom-category-labels="libraryCustomCategoryLabels"
          :library-next-step-desc="libraryNextStepDesc"

          :library-next-step-title="libraryNextStepTitle"
          :library-page-count="libraryPageCount"
          :library-source-label-map="librarySourceLabelMap"
          :library-topic-label-map="libraryTopicLabelMap"
          :library-workspace-desc="libraryWorkspaceDesc"
          :library-workspace-title="libraryWorkspaceTitle"
          :mock-answer-draft="mockAnswerDraft"
          ock-all-ck-hint-text="mockHintText"
          :mock-hint-label="mockHintLabel"

          :mock-question-reference
="activeQuestionReference"
          :mock-messages="displayMessages"
          :mock-panel-meta="mockPanelMeta"
          :mock-feedback-style="currentFeedbackStyle"
          :mock-question-threads="mockAllQuestionThreads"
          :mock-active-question-thread-id="activeQuestionThreadId"
          :mock-practice-plan="currentPracticePlan"
          :mock-has-next-question="hasNextMockFollowUp"
          :mock-has-recent-history="hasRestorableHistoryPreview"
          :mock-is-awaiting-setup="isMockAwaitingSetup"
          :mock-session-status-text="mockSessionStatusText"
          :mock-answered-count="mockAnsweredCount"
          :mock-current-question-position="mockCurrentQuestionPosition"
          :mock-total-count="mockTotalCount"
          :mock-generated-thread-count="generatedThreadCount"
          :mock-is-viewing-history-preview="flowMode === 'history_preview'"
          :mock-scene-reset-version="mockSceneResetVersion"
          :mock-auto-enter-fullscreen="shouldAutoEnterMockFullscreen"
          :mock-question-prompt="mockQuestionPrompt"
          :mock-scroll-version="mockScrollVersion"
          :mock-stream-error="mockStreamError"
          :mock-stream-connection-hint="mockStreamConnectionHint"
          :mock-stream-recovery-hint="mockStreamRecoveryHint"
          :mock-can-retry-stream="canRetryMockStream"
          :mock-retry-action-label="retryMockActionLabel"
          :mock-is-finishing-report="isFinishingMockReport"
          :mock-stream-mode="mockStreamMode"
          :mock-stream-mode-label="mockStreamModeLabel"
          :overview-primary-action-label="overviewPrimaryActionLabel"
          :overview-progress-percent="overviewProgressPercent"
          :overview-status-label="overviewStatusLabel"
          :overview-summary-items="overviewSummaryItems"
          :overview-practice-route-note="overviewPracticeRouteNote"
          :overview-analytics-suspended="overviewAnalyticsSuspended"
          :report-header-meta="reportHeaderMeta"
          :report-generation-success-visible="reportGenerationSuccessVisible"
          :report-answer-snapshot="reportAnswerSnapshot"
          :report-question-reviews="reportQuestionReviews"
          :report-focus-areas="reportFocusAreas"

          :report-latest-history="reportLatestHistory"
          :report-overview-stats="reportOverviewStats"
          :report-primary-weakness="reportPrimaryWeakness"
          :report-scene-summary="reportSceneSummary"
          :report-snapshot-items="reportSnapshotItems"
          :report-summary-body="reportSummaryBody"
          :report-summary-headline="reportSummaryHeadline"
          :report-suggestion-list="reportSuggestionList"
          :report-weakness-tags="reportWeaknessTags"
          :selected-document="selectedD
ocument"
          :selected-document-id="selectedDocumentId"
          :show-import-feedback="showImportFeedback"
          :topic-label-map="topicLabelMap"
          :material-compile-count="materialCompileOptions.count"
          :material-compile-count-max="materialCompileCountMax"
          :material-order-mode="materialOrderMode"
          :material-topic-filter="materialTopicFilterValue"
          :material-topic-tabs="materialTopicTabs"
          :material-filtered-question-total="materialFilteredQuestionTotal"
          :material-pool-question-total="materialPoolQuestionTotal"
          :material-preview-count="materialPreviewCount"
          :material-preview-signature="materialPreviewSignature"
          :material-group-shortfall-text="materialGroupShortfallText"
          :material-is-preparing="materialIsPreparing"
          :material-pool-status-label="materialPoolStatusLabel"
          :material-preview-items="materialPreviewItems"
          :can-start-material-mock="canStartMaterialMock"
          :practice-compile-count="practiceCompileOptions.count"
          :practice-pool-plan-snapshot="practicePoolPlanSnapshot"
          :practice-pool-question-total="practicePoolQuestionTotal"
          :practice-preview-signature="practicePreviewSignature"
          :practice-group-shortfall-text="practiceGroupShortfallText"
          :practice-is-preparing="practiceIsPreparing"
          :practice-pool-status-label="practicePoolStatusLabel"
          :practice-pool-stale-text="practicePoolStaleText"
          :practice-preview-items="practicePreviewItems"
          :can-start-practice="canStartPractice"
          @back-library="handleReportBackToLibrary"
          @back-overview="openSceneContent('overview')"
          @clear-mock-answer="clearMockAnswer"
          @clear-mock-history="handleClearMockHistory"
          @open-mock-library="openSceneContent('library')"
          @open-mock-practice="openSceneContent('feedback')"
          @continue-mock="handleReportContinueMock"
          @continue-practice="handleReportContinuePractice"
          @open-history="handleReportOpenHistory"
          @open-library="handleOverviewSecondaryAction"
          @open-mock="openMockSceneFromLibrary"
          @open-practice="openSceneContent('feedback')"
          @open-report="handleReportOpenLatest"
          @open-workbench-report="handleReportOpenWorkbenchReport"
          @pick-files="pickLibraryFiles"
          @pick-folder="pickLibraryFolder"
          @primary-action="handleOverviewPrimaryAction"
          @resolve-content-lead="resolveContentLeadElement"
          @resolve-content-panel="resolveContentPanelElement"
          @resolve-content-section="resolveContentSectionElement"
          @select-document="setSelectedDocumentId($event)"
          @delete-document="handleDeleteLibraryDocument"
          @update-document-categories="handleUpdateLibraryDocumentCategories"
          @select-mock-question-thread="selectQuestionThread"
          @start-practice="handlePracticeStart"
          @next-mock-question="rotateMockFollowUp"
          @stop-mock-stream="handleMockStop"
          @retry-mock-stream="retryMockStream"
          @submit-mock-answer="submitMockAnswer"
          @finish-mock-session="handleMockFinish"
          @update-mock-feedback-style="handleMockFeedbackStyleChange"
          @consume-auto-enter-fullscreen="consumeMockAutoEnterFullscreen"
          @update-active-filter="libraryActiveFilter = $event"
          @update-library-page="libraryCurrentPage = $event"
          @update-material-compile-count="handleMaterialCompileCountChange"
          @update-material-order-mode="handleMaterialOrderModeChange"
          @update-material-topic-filter="handleMaterialTopicFilterChange"
          @prepare-material="handlePrepareMaterialQuestions"
          @start-material-mock="handleStartMaterialMockFromLibrary"
          @prepare-practice="handlePreparePracticeQuestions"
          @update-practice-compile-count="handlePracticeCompileCountChange"
          @update-mock-answer-draft="mockAnswerDraft = $event"
        />

        <SpaceReportPreviewModal
          v-model:show="isRo0%rtPreviewVisible"
          :has-summary="Boolean(reportSceneSummary)"
          :summary-headline="reportSummaryHeadline"
          :summary-body="reportSummaryBody"
          :header-meta="reportHeaderMeta"
          :focus-areas="reportFocusAreas"
          :weakness-tags="reportWeaknessTags"
          :answer-snapshot="reportAnswerSnapshot"
          :question-reviews="reportQuestionReviews"
          :suggestion-list="reportSuggestionList"
          :snapshot-items="reportSnapshotItems"
          @continue-practice="handleReportPreviewContinuePractice"
          @continue-mock="handleReportPreviewContinueMock"
        />
      </div>%
    </div>
  </div>
</template>

<style lang="scss" scoped>
.interview-space-showcase {
  --ease-orbit: cubic-bezier(0.2, 0.9, 0.22, 1);
  --ease-cinematic: cubic-bezier(0.18, 0.92, 0.2, 1);
  --ease-reform: cubic-bezier(0.16, 1, 0.24, 1);
  --scene-takeover-duration: 0.98s;
  --scene-flare-duration: 0.9s;
  --panel-collapse-duration: 0.9s;
  --panel-reform-duration: 1.08s;
  --scroll-sync-duration: 0.92s;
  --space-header-height: 59px;
  position: relative;
  display: flex;
  flex-direction: column;
  flex: 1;
  min-height: var(--page-viewport-height, 100vh);
  height: 100%;
  color: #fff;
  overflow-x: hidden;
  overflow-y: auto;
  overscroll-behavior: contain;
  /* 登录后仍可滚动，但不占位显示滚动条，避免内容区被挤窄 */
  scrollbar-width: none;
  -ms-overflow-style: none;
  transi: non <=;

  background: #070c15;

  &::-webkit-scrollbar {
    display: none;
    width: 0;
    height: 0;
  }

  > .space-header {
    position: sticky;
    top: 0;
    z-index: 12;
    flexink:  <=;

  }
}

.showcase-body {
  position: relative;
  z-index: 2;
  display: flex;
  flex: 1;
  flex-direction: column;
  min-height: 0;
  width: 100%;
}

.cosmos-gate-root {
  display: flex;
  flex: 1;
  flex-direction: column;
  width: 100%;
  min-height: 0;
}

.cosmos-gate-root.is-entrance-pending:not(.is-content-revealed) {
  .copy-column,
  .visual-column,
  .content-stack {
    opacity: 0;
    transform: translateY(20px) scale(0.97);
    pointer-events: none;
  }
}

.cosmos-gate-root.is-content-revealed {
  .copy-column {
    animation: none;
    opacity: 1;
    transform: none;
  }

  .content-stack {
    animation: none;
    opacity: 1;
    transform: none;
  }
}

.interview-space-showcase.is-auto-scrolling {
  scroll-behavior: auto;
}

.interview-space-showcase.is-user-scrolling {
  --scroll-performance-mode: 1;
}

.hero-stage {
  --hero-planet-center-x: calc(var(--page-viewport-width, 100vw) * 0.66);
  --hero-planet-radius: calc(
    min(calc(var(--page-viewport-width, 100vw) * 0.18), 360px) * 1.38 / 2
  );
  --hero-copy-gap: 100px;
  --hero-copy-width: min(
    520px,
    calc(
      var(--hero-planet-center-x) - var(--hero-planet-radius) - var(
          --hero-copy-gap
        ) -
        34px
    )
  );

  position: relative;
  z-index: 2;
  display: grid;
  grid-template-columns: minmax(320px, 520px) 1fr;
  gap: 20px;
  min-height: calc(var(--page-viewport-height, 100vh) - 92px);
  padding: 10px 34px 240px;
}

.hero-stage > .visual-column {
  grid-column: 1 / -1;
  grid-row: 1;
}

.copy-column {
  position: relative;
  z-index: 3;
  grid-column: 1 / -1;
  grid-row: 1;
  padding-top: 12px;
  min-height: 420px;
  pointer-events: none;
}

.copy-inner {
  position: absolute;
  top: 80px;
  right: calc(
    var(--page-viewport-width, 100vw) - var(--hero-planet-center-x) +
      var(--hero-planet-radius) + var(--hero-copy-gap) - 100px
  );
  width: max(320px, var(--hero-copy-width));
}

.copy-column h1 {
  display: flex;
  align-items: flex-start;
  min-height: calc(2 * 0.98em);
  max-width: 10ch;
  margin: 0;
  font-size: clamp(39px, 4.5vw, 68px);
  line-height: 0.98;
  font-weight: 600;
}

.summary {
  max-width: 520px;
  margin-top: 22px;
  color: rgb(250 250 255 / 0.9);
  font-size: 18px;
  line-height: 1.6;
  font-weight: 400;
}

.bullet-list {
  display: grid;
  gap: 10px;
  margin-top: 22px;
  padding-left: 20px;
}

.bullet-list li {
  color: rgb(251 252 255 / 0.92);
  font-size: 16px;
  line-height: 1.4;
}

.scene-copy-enter-active {
  transition:
    opacity 0.42s var(--ease-orbit),
    transform 0.42s var(--ease-orbit);
}

.scene-copy-leave-active {
  transition:
    opacity 0.24s ease,
    transform 0.24s ease;
}

.scene-copy-enter-from,
.scene-copy-leave-to {
  opacity: 0;
  transform: translate3d(0, 10px, 0);
}

.scene-copy-enter-active .copy-inner,
.scene-copy-leave-active .copy-inner {
  will-change: opacity, transform;
  backface-visibility: hidden;
}

@media (max-width: 1100px) {
  .hero-stage {
    grid-template-columns: 1fr;
    padding-bottom: 320px;
  }

  .copy-inner {
    inset: 0 auto auto 0;
    width: min(520px, 100%);
  }
}

@media (max-width: 780px) {
  .hero-stage {
    padding-left: 18px;
    padding-right: 18px;
  }

  .copy-column h1 {
    font-size: clamp(46px, 15vw, 74px);
  }
}
</style>
