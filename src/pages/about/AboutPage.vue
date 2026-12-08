<script setup lang="ts">
import { ExternalLink } from '@lucide/vue';
import { RouterLink } from 'vue-router';
import { Descriptions, DescriptionItem } from '@/components/descriptions';
import { PageContainer } from '@/components/layout';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { appBrand } from '@/config/brand';
import { useAppI18n } from '@/locales';
import { formatDateTime } from '@/utils';

const { t, locale } = useAppI18n();
// AI modified: show the manifest shipped with this build, including catalog version ranges.
const project = __APP_ABOUT_INFO__;
const buildId = __APP_BUILD_ID__.slice(0, 8);
const packageGroups = ['dependencies', 'devDependencies'] as const;
</script>
<template>
  <PageContainer as="article" layout="content" class="max-w-5xl gap-6">
    <header class="space-y-3 rounded-xl border bg-card p-5 sm:p-6">
      <div class="flex flex-wrap items-center gap-3">
        <h2 class="text-2xl font-semibold">{{ appBrand.name }}</h2>
        <Badge variant="secondary">v{{ project.version }}</Badge>
      </div>
      <p class="text-sm text-muted-foreground">{{ t('pages.about.intro') }}</p>
      <div class="flex flex-wrap gap-2">
        <Button as-child variant="outline" size="sm"
          ><a :href="project.repositoryUrl" target="_blank" rel="noopener noreferrer"
            >{{ t('nav.pages.repository') }}<ExternalLink aria-hidden="true" /></a
        ></Button>
        <Button as-child variant="outline" size="sm"
          ><RouterLink to="/resources/license">{{ t('nav.pages.license') }}</RouterLink></Button
        >
      </div>
    </header>
    <section class="space-y-3">
      <h2 class="font-semibold">{{ t('pages.about.build') }}</h2>
      <Descriptions :columns="3" bordered>
        <DescriptionItem :label="t('pages.about.version')" :value="project.version" />
        <DescriptionItem
          :label="t('pages.about.time')"
          :value="formatDateTime(project.buildTime, locale)"
        />
        <DescriptionItem :label="t('pages.about.id')" :value="buildId" />
        <DescriptionItem :label="t('pages.about.license')" :value="project.license" />
        <DescriptionItem :label="t('pages.about.node')" :value="project.nodeEngine" />
        <DescriptionItem :label="t('pages.about.preview')"
          ><a
            class="break-all underline"
            :href="project.homepage"
            target="_blank"
            rel="noopener noreferrer"
            >{{ project.homepage }}</a
          ></DescriptionItem
        >
      </Descriptions>
    </section>
    <section class="space-y-3">
      <h2 class="font-semibold">{{ t('pages.about.packages') }}</h2>
      <Tabs default-value="dependencies">
        <TabsList class="mb-3 gap-1 pb-2" :aria-label="t('pages.about.packages')"
          ><TabsTrigger
            class="min-h-11 sm:min-h-9"
            v-for="group in packageGroups"
            :key="group"
            :value="group"
            >{{ t('pages.about.' + group) }}</TabsTrigger
          ></TabsList
        >
        <TabsContent v-for="group in packageGroups" :key="group" :value="group">
          <Descriptions :columns="3" bordered
            ><DescriptionItem
              v-for="(version, name) in project[group]"
              :key="name"
              :label="name"
              :value="version"
              class="break-all"
          /></Descriptions>
        </TabsContent>
      </Tabs>
    </section>
  </PageContainer>
</template>
