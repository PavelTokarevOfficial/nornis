<script setup lang="ts">
import { LoaderCircle, Trash2 } from '@lucide/vue'
import {
  Alert,
  AlertDescription,
  Badge,
  Button,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
  Input,
  RadioGroup,
  RadioGroupItem,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow
} from '~~/shared/ui'
import { useProjectMembers } from '../model/useProjectMembers'

const props = defineProps<{
  slug: string
}>()

const {
  t,
  data,
  loading,
  loadError,
  actionError,
  busyUserId,
  suggestions,
  isSubmitting,
  submit,
  selectSuggestion,
  changePermission,
  removeMember
} = useProjectMembers(() => props.slug)
</script>

<template>
  <div class="flex flex-col gap-6">
    <Alert v-if="actionError" variant="destructive">
      <AlertDescription>{{ actionError }}</AlertDescription>
    </Alert>

    <section class="rounded-xl border border-border bg-card p-5">
      <h2 class="font-medium">{{ t('projects.members.addTitle') }}</h2>
      <p class="mt-1 text-sm text-muted-foreground">{{ t('projects.members.addDescription') }}</p>

      <form class="mt-4 grid gap-4 md:grid-cols-[minmax(0,1fr)_auto_auto]" @submit="submit">
        <FormField v-slot="{ componentField }" name="nickname">
          <FormItem class="relative">
            <FormLabel>{{ t('projects.members.nickname') }}</FormLabel>
            <FormControl>
              <Input
                v-bind="componentField"
                autocomplete="off"
                :placeholder="t('projects.members.nicknamePlaceholder')"
              />
            </FormControl>
            <FormMessage />
            <ul
              v-if="suggestions.length > 0"
              class="absolute top-full left-0 z-20 mt-1 max-h-56 w-full overflow-y-auto rounded-md border border-border bg-popover p-1 shadow-md"
            >
              <li v-for="suggestion in suggestions" :key="suggestion.id">
                <button
                  type="button"
                  class="w-full rounded-sm px-2 py-1.5 text-left text-sm hover:bg-accent hover:text-accent-foreground"
                  @click="selectSuggestion(suggestion)"
                >
                  {{ suggestion.nickname }}
                </button>
              </li>
            </ul>
          </FormItem>
        </FormField>

        <FormField v-slot="{ value, setValue }" name="permission">
          <FormItem>
            <FormLabel>{{ t('projects.members.permission') }}</FormLabel>
            <FormControl>
              <RadioGroup
                :model-value="value"
                class="flex h-9 items-center gap-4"
                @update:model-value="setValue"
              >
                <div class="flex items-center gap-2">
                  <RadioGroupItem id="new-member-read" value="READ" />
                  <label for="new-member-read" class="text-sm">{{
                    t('projects.permissions.READ')
                  }}</label>
                </div>
                <div class="flex items-center gap-2">
                  <RadioGroupItem id="new-member-edit" value="EDIT" />
                  <label for="new-member-edit" class="text-sm">{{
                    t('projects.permissions.EDIT')
                  }}</label>
                </div>
              </RadioGroup>
            </FormControl>
          </FormItem>
        </FormField>

        <div class="flex items-end">
          <Button type="submit" :disabled="isSubmitting" :aria-busy="isSubmitting">
            <LoaderCircle v-if="isSubmitting" class="animate-spin" />
            {{ isSubmitting ? t('projects.members.adding') : t('projects.members.add') }}
          </Button>
        </div>
      </form>
    </section>

    <section class="rounded-xl border border-border bg-card">
      <div v-if="loading" class="flex items-center gap-2 p-5 text-sm text-muted-foreground">
        <LoaderCircle class="size-4 animate-spin" />
        {{ t('projects.members.loading') }}
      </div>
      <Alert v-else-if="loadError" variant="destructive" class="m-5">
        <AlertDescription>{{ loadError }}</AlertDescription>
      </Alert>
      <Table v-else-if="data">
        <TableHeader>
          <TableRow>
            <TableHead>{{ t('projects.members.columns.nickname') }}</TableHead>
            <TableHead>{{ t('projects.members.columns.permission') }}</TableHead>
            <TableHead class="text-right">
              {{ t('projects.members.columns.actions') }}
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          <TableRow>
            <TableCell>
              <div class="flex flex-wrap items-center gap-2">
                <span class="font-medium">{{ data.owner.nickname }}</span>
                <Badge variant="secondary">{{ t('projects.members.ownerBadge') }}</Badge>
              </div>
            </TableCell>
            <TableCell class="text-muted-foreground">—</TableCell>
            <TableCell class="text-right text-muted-foreground">—</TableCell>
          </TableRow>
          <TableRow v-for="member in data.members" :key="member.userId">
            <TableCell class="font-medium">{{ member.nickname }}</TableCell>
            <TableCell>
              <Select
                :model-value="member.permission"
                :disabled="busyUserId !== null"
                @update:model-value="(value) => changePermission(member, value)"
              >
                <SelectTrigger
                  size="sm"
                  class="w-32"
                  :aria-label="t('projects.members.permission')"
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="READ">{{ t('projects.permissions.READ') }}</SelectItem>
                  <SelectItem value="EDIT">{{ t('projects.permissions.EDIT') }}</SelectItem>
                </SelectContent>
              </Select>
            </TableCell>
            <TableCell class="text-right">
              <Button
                type="button"
                variant="destructive"
                size="sm"
                :disabled="busyUserId !== null"
                @click="removeMember(member)"
              >
                <Trash2 />
                {{ t('projects.members.remove') }}
              </Button>
            </TableCell>
          </TableRow>
        </TableBody>
      </Table>
    </section>
  </div>
</template>
