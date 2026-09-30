<script setup lang="ts">
import { BarChart, LineChart, PieChart, RadarChart } from "echarts/charts";
import {
  GridComponent,
  LegendComponent,
  RadarComponent,
  TooltipComponent,
} from "echarts/components";
import type { ECElementEvent, ECharts, EChartsCoreOption } from "echarts/core";
import { init, use } from "echarts/core";
import { CanvasRenderer } from "echarts/renderers";
import {
  computed,
  nextTick,
  onBeforeUnmount,
  onMounted,
  ref,
  shallowRef,
  watch,
} from "vue";

use([
  BarChart,
  LineChart,
  PieChart,
  RadarChart,
  GridComponent,
  LegendComponent,
  RadarComponent,
  TooltipComponent,
  CanvasRenderer,
]);
// props是图表组件的属性，包括图表选项、高度、是否激活、是否在不激活时销毁图表等
const props = withDefaults(
  defineProps<{
    option: EChartsCoreOption;
    height?: number | string;
    active?: boolean;
    disposeOnInactive?: boolean;
  }>(),
  {
    height: 260,
    active: true,
    disposeOnInactive: true,
  },
);

const emit = defineEmits<{
  chartClick: [event: ECElementEvent];
}>();

const chartRef = ref<HTMLDivElement | null>(null);
const chart = shallowRef<ECharts | null>(null);

let resizeObserver: ResizeObserver | null = null;
let resizeFrame: number | null = null;
let isUnmounted = false;

// 计算图表高度
const chartStyle = computed(() => {
  const height =
    typeof props.height === "number" ? `${props.height}px` : props.height;

  return {
    height,
  };
});

// 图表自适应
// 在下一帧调整活动图表尺寸，合并连续的尺寸变化。
const resizeChart = () => {
  if (!props.active) return;
  if (resizeFrame !== null) return;

  resizeFrame = window.requestAnimationFrame(() => {
    resizeFrame = null;
    chart.value?.resize();
  });
};

// 设置图表选项
// 将新的图表配置应用到当前实例。
const setChartOption = (option: EChartsCoreOption) => {
  if (!props.active) return;
  chart.value?.setOption(
    {
      animation: false, // 关闭动画
      ...option,
    },
    {
      notMerge: true, // 不合并选项
      lazyUpdate: true, // 延迟更新选项
    },
  );
};

// 停止图表自适应
// 停止容器尺寸监听并释放观察器。
const stopResizeObserver = () => {
  resizeObserver?.disconnect();
  resizeObserver = null;
};

// 启动图表自适应
// 监听图表容器尺寸变化并触发图表自适应。
const startResizeObserver = () => {
  if (!chartRef.value || resizeObserver) return;
  resizeObserver = new ResizeObserver(() => resizeChart());
  resizeObserver.observe(chartRef.value);
};

// 销毁图表
// 取消待执行的尺寸更新并销毁图表实例。
const disposeChart = () => {
  if (resizeFrame !== null) {
    window.cancelAnimationFrame(resizeFrame);
    resizeFrame = null;
  }
  stopResizeObserver();
  chart.value?.dispose();
  chart.value = null;
};

// 初始化图表
// 初始化图表实例、绑定交互并启动尺寸监听。
const setupChart = async () => {
  if (!props.active || chart.value) return;

  await nextTick();

  if (!chartRef.value || isUnmounted || !props.active) return;

  chart.value = init(chartRef.value, undefined, {
    renderer: "canvas", // 使用Canvas渲染器
  });
  chart.value.on("click", (event) =>
    emit("chartClick", event as ECElementEvent),
  );
  setChartOption(props.option);
  startResizeObserver();
  resizeChart();
};

// 监听图表选项变化
watch(
  () => props.option,
  (option) => {
    setChartOption(option);
  },
);

// 监听图表状态变化
watch(
  () => props.active,
  (active) => {
    if (active) {
      void setupChart();
      return;
    }

    if (props.disposeOnInactive) {
      disposeChart();
      return;
    }

    if (resizeFrame !== null) {
      window.cancelAnimationFrame(resizeFrame);
      resizeFrame = null;
    }
    stopResizeObserver();
  },
);

onMounted(() => {
  void setupChart();
});

onBeforeUnmount(() => {
  isUnmounted = true;
  disposeChart();
});
</script>

<template>
  <div ref="chartRef" class="base-echarts" :style="chartStyle"></div>
</template>

<style lang="scss" scoped>
.base-echarts {
  width: 100%;
  min-height: 220px;
}
</style>
