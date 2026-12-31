import { useState, type FormEvent } from 'react';
import { AlertTriangle } from 'lucide-react';
import { authFetch } from '../lib/firebase';

interface IncidentFormProps {
  tripId: string;
  bookingId?: string;
  onClose: () => void;
  onSubmitted: (notice: string) => void;
}

export function IncidentForm({
  tripId,
  bookingId,
  onClose,
  onSubmitted,
}: IncidentFormProps) {
  const [incidentType, setIncidentType] = useState<
    'service_issue' | 'vehicle_issue' | 'stop_access' | 'safety_concern' | 'other'
  >('service_issue');
  const [description, setDescription] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (description.trim().length < 5) {
      setError('Please describe what happened (at least 5 characters).');
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const res = await authFetch('/api/incidents', {
        method: 'POST',
        body: JSON.stringify({
          tripId,
          bookingId,
          incidentType,
          description: description.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? 'Could not record incident.');
        return;
      }
      onSubmitted(
        data.notice ??
          'Incident recorded for operator review only. This does not contact emergency services.'
      );
      onClose();
    } catch {
      setError('Network error while submitting incident.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="mt-3 rounded-xl bg-[#0B132B] border border-amber-400/30 p-3.5 space-y-3"
    >
      <div className="flex items-start gap-2 text-xs text-amber-200">
        <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-400" />
        <p>
          <strong>Not emergency dispatch.</strong> Submitting creates an internal
          operator record only. Contact emergency services separately if anyone is in
          danger.
        </p>
      </div>

      <div>
        <label className="block text-xs text-slate-300 mb-1" htmlFor={`inc-type-${tripId}`}>
          Issue type
        </label>
        <select
          id={`inc-type-${tripId}`}
          value={incidentType}
          onChange={(e) =>
            setIncidentType(
              e.target.value as
                | 'service_issue'
                | 'vehicle_issue'
                | 'stop_access'
                | 'safety_concern'
                | 'other'
            )
          }
          className="w-full rounded-lg bg-[#131B36] border border-white/15 px-3 py-2 text-sm text-white"
        >
          <option value="service_issue">Service / delay issue</option>
          <option value="vehicle_issue">Vehicle issue</option>
          <option value="stop_access">Stop access / bay blocked</option>
          <option value="safety_concern">Safety concern</option>
          <option value="other">Other</option>
        </select>
      </div>

      <div>
        <label className="block text-xs text-slate-300 mb-1" htmlFor={`inc-desc-${tripId}`}>
          Details
        </label>
        <textarea
          id={`inc-desc-${tripId}`}
          rows={3}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="Describe what happened..."
          className="w-full rounded-lg bg-[#131B36] border border-white/15 px-3 py-2 text-sm text-white placeholder:text-slate-500"
        />
      </div>

      {error && (
        <p role="alert" className="text-xs text-red-300">
          {error}
        </p>
      )}

      <div className="flex items-center justify-end gap-2">
        <button
          type="button"
          onClick={onClose}
          className="px-3 py-1.5 rounded-lg text-xs font-medium text-slate-300 hover:bg-white/10 cursor-pointer"
        >
          Cancel
        </button>
        <button
          type="submit"
          disabled={submitting}
          className="px-3.5 py-1.5 rounded-lg bg-amber-400 hover:bg-amber-300 disabled:opacity-60 text-[#0B132B] text-xs font-bold cursor-pointer"
        >
          {submitting ? 'Saving...' : 'Submit record'}
        </button>
      </div>
    </form>
  );
}
