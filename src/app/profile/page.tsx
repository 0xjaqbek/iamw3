export default function ProfilePage() {
  return (
    <div className="flex min-h-[calc(100vh-7.5rem)] flex-col items-center justify-center p-4">
      <div className="rounded-2xl border border-dashed border-border p-12 text-center">
        <p className="text-lg font-medium">Profile</p>
        <p className="mt-1 text-sm text-muted-foreground">
          User profile &amp; settings
        </p>
      </div>
    </div>
  );
}
