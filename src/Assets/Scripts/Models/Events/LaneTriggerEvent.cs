namespace Assets.Scripts.Models.Events
{
    public class LaneTriggerEvent : BaseEvent
    {
        public LaneTriggerEvent(char laneId)
        {
            LaneId = laneId;
        }

        public char LaneId { get; set; }
    }
}
