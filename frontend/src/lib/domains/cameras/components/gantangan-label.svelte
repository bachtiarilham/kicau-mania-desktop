<script lang="ts">
  let { label, class: className = "" }: { label: string; class?: string } = $props();
</script>

<span class="min-w-0 truncate text-foreground {className}" title={label}>{label}</span>
