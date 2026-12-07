from celery import Celery

from app.core.config import get_settings

settings = get_settings()

celery_app = Celery(
    "ast_detector_worker",
    broker=settings.REDIS_URL,
    backend=settings.REDIS_URL,
)

celery_app.conf.update(
    task_serializer="json",
    accept_content=["json"],
    result_serializer="json",
    timezone="UTC",
    enable_utc=True,
    task_soft_time_limit=30,
    task_time_limit=60,
)


@celery_app.task(name="ast.run_batch_evaluation")
def task_run_batch_evaluation(dataset_split: str = "test", run_name: str = "Async Evaluation"):
    from app.core.database import SessionLocal
    from app.evaluation.evaluator import run_evaluation

    db = SessionLocal()
    try:
        res = run_evaluation(db, run_name=run_name, dataset_split=dataset_split)
        return {"evaluation_id": res.id, "accuracy": res.accuracy, "total_samples": res.total_samples}
    finally:
        db.close()

